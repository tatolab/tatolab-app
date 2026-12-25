//! The memory a viewer asks the runtime to hand a frame in: what the window imports with no copy, or
//! rows the CPU reads where it cannot.

#[cfg(any(target_os = "linux", target_os = "windows"))]
use streamlib_gpu_frame_import_client::{GpuPoolFrameHeldByAViewer, GpuPoolFrameHoldRefusal, GpuPoolFrameImporterOfAViewer};

use super::electron_pixel_format_of;
#[cfg(any(target_os = "linux", target_os = "windows"))]
use super::{NO_SURFACE_SHARE_ADDRESS_REFUSAL, RuntimeViewerReaderState};

/// What a display-import viewer does with a frame its display hold answered: `held_format` is the
/// held frame's format, `None` when the runtime refused the hold.
#[cfg(any(target_os = "linux", target_os = "windows", test))]
#[derive(Debug, PartialEq, Eq)]
pub(super) enum AfterADisplayHold {
    /// The frame is in a format Electron imports: hand it over.
    HandItOver,
    /// The hold was refused, or the frame is in a format Electron cannot import, which the runtime
    /// may refuse to copy for a display at all: ask for the frame again as rows the CPU reads.
    AskForACpuRead,
}

#[cfg(any(target_os = "linux", target_os = "windows", test))]
pub(super) fn after_a_display_hold(held_format: Option<&str>) -> AfterADisplayHold {
    match held_format {
        Some(format_wire_name) if electron_pixel_format_of(format_wire_name).is_some() => AfterADisplayHold::HandItOver,
        _ => AfterADisplayHold::AskForACpuRead,
    }
}

/// What a display-import viewer does with the CPU read it asked for after a display hold, which
/// `display_was_refused` says was refused or held in a format Electron cannot import.
#[cfg(any(target_os = "linux", target_os = "windows", test))]
#[derive(Debug, PartialEq, Eq)]
pub(super) enum AfterACpuReadInPlaceOfADisplayHold {
    /// The window can import none of the viewer's frames: hand the CPU read over, and ask every later
    /// frame of the viewer as a CPU read.
    HandItOverAndReadByTheCpuFromNowOn,
    /// The refusal may be this frame's own: hand the CPU read over, and ask the next frame as a
    /// display import.
    HandItOverThisTime,
    /// The display hold was refused for a frame in a format Electron imports, so the format is not
    /// why: the refusal stands, and the viewer keeps asking for display imports.
    TheDisplayRefusalStands,
}

/// How many display holds in a row the runtime refuses before a Windows viewer asks for CPU reads
/// alone: a graphics card that shares no memory with Direct3D refuses every frame alike.
#[cfg(any(target_os = "linux", target_os = "windows", test))]
pub(super) const DISPLAY_REFUSALS_IN_A_ROW_THAT_END_DISPLAY_IMPORTS: u32 = 5;

/// `refusals_in_a_row_copied_instead` counts the display holds refused in a row, this one included,
/// where a refused frame is shown by its CPU read (Windows); `None` where the refusal stands (Linux).
#[cfg(any(target_os = "linux", target_os = "windows", test))]
pub(super) fn after_a_cpu_read_in_place_of_a_display_hold(
    display_was_refused: bool,
    cpu_read_format: &str,
    refusals_in_a_row_copied_instead: Option<u32>,
) -> AfterACpuReadInPlaceOfADisplayHold {
    if !display_was_refused || electron_pixel_format_of(cpu_read_format).is_none() {
        return AfterACpuReadInPlaceOfADisplayHold::HandItOverAndReadByTheCpuFromNowOn;
    }
    match refusals_in_a_row_copied_instead {
        None => AfterACpuReadInPlaceOfADisplayHold::TheDisplayRefusalStands,
        Some(refusals_in_a_row) if refusals_in_a_row < DISPLAY_REFUSALS_IN_A_ROW_THAT_END_DISPLAY_IMPORTS => {
            AfterACpuReadInPlaceOfADisplayHold::HandItOverThisTime
        }
        Some(_) => AfterACpuReadInPlaceOfADisplayHold::HandItOverAndReadByTheCpuFromNowOn,
    }
}

/// Why a window on the graphics card `window_card_uuid` cannot import a frame whose Direct3D 11
/// texture lies on `texture_card_uuid`, `None` for a frame that is no such texture; `None` when it
/// can. Chromium must never be handed another card's texture: opening one ends its GPU process's work.
#[cfg(any(target_os = "windows", test))]
pub(super) fn why_the_window_cannot_import_the_texture(texture_card_uuid: Option<&str>, window_card_uuid: Option<&str>) -> Option<String> {
    match (texture_card_uuid, window_card_uuid) {
        (Some(texture_card), Some(window_card)) if texture_card == window_card => None,
        (Some(texture_card), window_card) => Some(format!(
            "the frame is on graphics card {texture_card} and the window on {}",
            window_card.unwrap_or("one the app could not name")
        )),
        (None, _) => Some("the frame crossed as no Direct3D 11 texture".to_owned()),
    }
}

/// Why the window cannot import `held`'s memory, `None` when it can.
#[cfg(target_os = "windows")]
fn why_the_window_cannot_import(held: &GpuPoolFrameHeldByAViewer, window_graphics_card_uuid: Option<&str>) -> Option<String> {
    let texture_card_uuid = held
        .pool_slot()
        .d3d11_texture_and_its_device_uuid()
        .map(|(_, exporting_device_uuid)| streamlib_consumer_rhi::lowercase_hex_of_vulkan_device_uuid(exporting_device_uuid));
    why_the_window_cannot_import_the_texture(texture_card_uuid.as_deref(), window_graphics_card_uuid)
}

/// Hold the frame `slot` names in memory Electron's window can be handed: a display-import viewer
/// asks for a CPU read when the display hold cannot be shown, as [`after_a_display_hold`] and
/// [`after_a_cpu_read_in_place_of_a_display_hold`] decide.
#[cfg(any(target_os = "linux", target_os = "windows"))]
pub(super) fn hold_the_frame_in_memory_the_window_reads(
    reader_state: &mut RuntimeViewerReaderState,
    slot: streamlib_ipc_types::GpuPoolSlotFrameDescriptorBody,
) -> std::result::Result<GpuPoolFrameHeldByAViewer, GpuPoolFrameHoldRefusal> {
    let Some(gpu_pool_frame_importer) = &reader_state.gpu_pool_frame_importer else {
        return Err(GpuPoolFrameHoldRefusal::Refused(NO_SURFACE_SHARE_ADDRESS_REFUSAL.to_owned()));
    };
    let held_or_refused = gpu_pool_frame_importer.hold_the_frame(slot);
    if reader_state.viewed_frame_read_by == streamlib_surface_client::ViewedFrameReadBy::CpuRead {
        return held_or_refused;
    }
    #[cfg(target_os = "windows")]
    let why_the_window_cannot_import_it = held_or_refused
        .as_ref()
        .ok()
        .and_then(|held| why_the_window_cannot_import(held, reader_state.window_graphics_card_uuid.as_deref()));
    // Linux hands Chromium every DMA-BUF the runtime answers.
    #[cfg(target_os = "linux")]
    let why_the_window_cannot_import_it = None::<String>;
    let held_format = held_or_refused
        .as_ref()
        .ok()
        .filter(|_| why_the_window_cannot_import_it.is_none())
        .map(|held| held.pool_slot().format_wire_name());
    if after_a_display_hold(held_format) == AfterADisplayHold::HandItOver {
        reader_state.display_refusals_in_a_row = 0;
        reader_state.read_by_the_cpu_because = None;
        return held_or_refused;
    }
    let display_refusal = held_or_refused.err();
    let refusals_in_a_row_copied_instead = (cfg!(windows) && matches!(display_refusal, Some(GpuPoolFrameHoldRefusal::Refused(_))))
        .then(|| reader_state.display_refusals_in_a_row.saturating_add(1));
    let surface_share_address = reader_state
        .surface_share_address
        .clone()
        .ok_or_else(|| GpuPoolFrameHoldRefusal::Refused(NO_SURFACE_SHARE_ADDRESS_REFUSAL.to_owned()))?;
    let cpu_read_frame_importer =
        GpuPoolFrameImporterOfAViewer::new(surface_share_address, streamlib_surface_client::ViewedFrameReadBy::CpuRead);
    let cpu_held = cpu_read_frame_importer
        .hold_the_frame(slot)
        .map_err(|cpu_read_refusal| display_refusal.clone().unwrap_or(cpu_read_refusal))?;
    let cpu_read_format = cpu_held.pool_slot().format_wire_name();
    let after_the_cpu_read =
        after_a_cpu_read_in_place_of_a_display_hold(display_refusal.is_some(), cpu_read_format, refusals_in_a_row_copied_instead);
    if let (AfterACpuReadInPlaceOfADisplayHold::TheDisplayRefusalStands, Some(display_refusal)) = (&after_the_cpu_read, &display_refusal) {
        return Err(display_refusal.clone());
    }
    reader_state.read_by_the_cpu_because = Some(match (display_refusal, why_the_window_cannot_import_it) {
        (Some(GpuPoolFrameHoldRefusal::Recycled(words) | GpuPoolFrameHoldRefusal::Refused(words)), _) | (None, Some(words)) => words,
        (None, None) => format!("a window imports no {cpu_read_format} frame"),
    });
    reader_state.display_refusals_in_a_row = refusals_in_a_row_copied_instead.unwrap_or(0);
    if after_the_cpu_read == AfterACpuReadInPlaceOfADisplayHold::HandItOverAndReadByTheCpuFromNowOn {
        reader_state.gpu_pool_frame_importer = Some(cpu_read_frame_importer);
        reader_state.viewed_frame_read_by = streamlib_surface_client::ViewedFrameReadBy::CpuRead;
    }
    Ok(cpu_held)
}
