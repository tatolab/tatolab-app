//! Tato Studio's reader of one runtime viewer: it takes the reserved subscriber slot of the channel
//! `open_viewer` answered, reads the latest message the port's node wrote, or every one for a viewer
//! `open_viewer` said reads every message, and for an Image message
//! claims and imports the pooled frame it names, handing Electron's `sharedTexture` what it imports
//! from (DMA-BUF planes on Linux, an IOSurface on macOS, a Direct3D 11 texture on Windows), or the
//! frame's rows copied for a frame the window cannot import. A frame stays claimed against the runtime's
//! reuse until `releaseHeldImageFrame` names it. Every other message comes with what its
//! descriptor states: a Channels block's layout, a Packets unit's codec, an Array frame's attribute
//! table, and a Records message decoded to JSON.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use napi::bindgen_prelude::{AsyncTask, Buffer};
use napi::threadsafe_function::{ThreadsafeFunction, ThreadsafeFunctionCallMode};
use napi::{Env, Error, Result, Status, Task};
use napi_derive::napi;
use parking_lot::Mutex;
use streamlib_gpu_frame_import_client::{GpuPoolFrameHeldByAViewer, GpuPoolFrameHoldRefusal, GpuPoolFrameImporterOfAViewer};
use streamlib_ipc_types::{
    ArrayFrameAttributeResidency, ArrayFrameDescriptorBody, ChannelsBlockDescriptorBody,
    ChannelsBlockSampleType, DataChannelPayloadDescriptorKind, ImageFrameDescriptorBody,
    MessageGroupBoundary, MessageReadFromAReservedSlot, OutputPortViewerReader, OutputPortViewerReads, OutputPortViewerWake,
    PacketsUnitDescriptorBody, array_frame_attribute_table_of,
};

mod picture_color;
use picture_color::{PictureColorOfTheFrame, ocio_encoding_words_of, picture_color_of};

/// One plane of a DMA-BUF frame, as Electron's `nativePixmap.planes[]` takes it.
#[napi(object, use_nullable = true)]
pub struct RuntimeViewerDmaBufPlane {
    /// The plane's file descriptor, valid until the frame is released.
    pub fd: i32,
    pub stride: u32,
    pub offset: u32,
    pub size: u32,
}

/// An Image frame the reader holds claimed, with what Electron imports it from.
#[napi(object, use_nullable = true)]
pub struct RuntimeViewerImageFrame {
    /// The id `releaseHeldImageFrame` takes.
    pub held_frame_id: u32,
    pub width: u32,
    pub height: u32,
    /// The runtime's wire name of the pixel format (`"bgra32"`, `"rgba32"`, `"nv12"`, …).
    pub format_wire_name: String,
    /// Electron's `pixelFormat` for the format, or `null` when Electron cannot import it.
    pub electron_pixel_format: Option<String>,
    /// The first plane's row pitch, padding included.
    pub bytes_per_row: u32,
    /// Linux: each plane's DMA-BUF, first plane first; `null` when the memory crossed as an opaque handle.
    pub dma_buf_planes: Option<Vec<RuntimeViewerDmaBufPlane>>,
    /// Linux: Electron's `nativePixmap.modifier` for the planes, the DRM format modifier the runtime
    /// states for them, in decimal.
    pub dma_buf_modifier: Option<String>,
    /// The first plane's rows, copied: on Linux and Windows for memory that crossed as an opaque
    /// handle, and on every platform for a format Electron cannot import.
    pub cpu_read_bytes: Option<Buffer>,
    /// macOS: the frame's `IOSurfaceRef`, as the pointer bytes Electron's `handle.ioSurface` takes.
    pub io_surface: Option<Buffer>,
    /// Windows: the frame's shared Direct3D 11 texture, as the handle bytes Electron's
    /// `handle.ntHandle` takes; valid until the frame is released.
    pub nt_handle: Option<Buffer>,
    /// The id of the color space the frame names, from the runtime's table of color space
    /// names; 0 for a frame that names none.
    pub color_space_id: u32,
    /// The name of that color space, as OCIO's ACES studio config spells it; `null` for a frame
    /// that names none, or names an id this build's table lacks.
    pub color_space_name: Option<String>,
    /// How that color space encodes light, as OCIO's `encoding` attribute spells it
    /// (`scene-linear`, `log`, `sdr-video`, …); `null` where the name is.
    pub color_space_encoding: Option<String>,
    /// Whether the frame's format holds 8 bits a channel, as the runtime states it of its
    /// formats; `null` for a format the runtime's table lacks.
    pub holds_8_bit_channels: Option<bool>,
}

/// A Channels block's layout, as its descriptor states it; the payload holds `channelCount` runs
/// of `samplesPerChannel` samples, channel by channel.
#[napi(object, use_nullable = true)]
#[derive(Clone)]
pub struct RuntimeViewerChannelsBlock {
    /// The index, counted from the stream's first sample, of the block's first sample.
    pub start_sample: f64,
    pub sample_rate: u32,
    pub channel_count: u32,
    pub samples_per_channel: u32,
    /// `f32` or `f64`, or `null` for a sample type this build does not know.
    pub sample_type: Option<String>,
}

/// One row of an Array frame's attribute table.
#[napi(object, use_nullable = true)]
#[derive(Clone)]
pub struct RuntimeViewerArrayAttribute {
    pub name: String,
    /// The element type's wire name, such as `float32`.
    pub dtype: String,
    /// The dimensions, outermost first.
    pub shape: Vec<f64>,
    /// `cpu` for data in the payload, `gpu` for data in a GPU pool slot.
    pub residency: String,
    /// A CPU attribute's data offset into the payload.
    pub payload_byte_offset: Option<f64>,
    /// A CPU attribute's data length.
    pub byte_len: Option<f64>,
}

/// A message a viewer read from the port.
#[napi(object, use_nullable = true)]
pub struct RuntimeViewerMessageRead {
    /// The layout the message's payload descriptor names: `image_frame`, `channels_block`,
    /// `packets_unit`, `records_message`, `array_frame`, `bundle_frame`, or `bytes` for a payload no
    /// descriptor describes.
    pub message_layout: String,
    /// The node's publish stamp, in nanoseconds of its project's clock.
    pub timestamp_ns: i64,
    /// Messages lost ahead of this one: passed over by a viewer reading the latest, or overwritten on
    /// a ring the viewer fell behind on.
    pub skipped_since_last_read: f64,
    /// The Image frame, for an Image message.
    pub image_frame: Option<RuntimeViewerImageFrame>,
    /// The payload as the node wrote it, for every message but an Image frame.
    pub payload: Option<Buffer>,
    /// Whether the message opens a group: a Packets unit's keyframe flag.
    pub starts_group: bool,
    /// A Channels message's block layout.
    pub channels_block: Option<RuntimeViewerChannelsBlock>,
    /// A Packets message's codec name, empty for a plain byte stream.
    pub packets_codec: Option<String>,
    /// An Array message's attribute table.
    pub array_attributes: Option<Vec<RuntimeViewerArrayAttribute>>,
    /// A Records message decoded from its msgpack to JSON text.
    pub records_json: Option<String>,
    /// Why the message's descriptor or payload did not read as the descriptor states.
    pub unreadable_because: Option<String>,
}

/// How a viewer's window takes the runtime's Image frames; macOS always hands it an IOSurface.
#[napi(object, use_nullable = true)]
pub struct HowTheWindowReadsFrames {
    /// `display_import` for memory the display imports, or `cpu_read` for rows the CPU reads.
    pub viewed_frame_read_by: String,
    /// Windows: the `deviceUuid` of the graphics card the window is drawn on, as
    /// `graphicsCardsInTheOrderARuntimeTriesThem` names it. A frame on any other card, or any frame
    /// where it is `null`, is read by the CPU.
    pub window_graphics_card_uuid: Option<String>,
}

struct RuntimeViewerReaderState {
    output_port_viewer_reader: OutputPortViewerReader,
    gpu_pool_frame_importer: Option<GpuPoolFrameImporterOfAViewer>,
    /// Linux and Windows: the surface-sharing address, kept to open a CPU-read importer in place of the
    /// display-import one.
    #[cfg(any(target_os = "linux", target_os = "windows"))]
    surface_share_address: Option<String>,
    /// Linux and Windows: how `gpu_pool_frame_importer` asks for each frame; a display-import viewer moves to
    /// CPU reads for good once a frame comes in a format Electron cannot import.
    #[cfg(any(target_os = "linux", target_os = "windows"))]
    viewed_frame_read_by: streamlib_surface_client::ViewedFrameReadBy,
    /// Windows: the UUID of the graphics card the window is drawn on, in lowercase hex; a frame on
    /// another card is read by the CPU.
    #[cfg(target_os = "windows")]
    window_graphics_card_uuid: Option<String>,
    held_image_frames_by_id: BTreeMap<u32, GpuPoolFrameHeldByAViewer>,
    next_held_frame_id: u32,
    /// Messages a latest-message read passed over without reading one, whose frames were
    /// recycled before the viewer held them: counted as skipped by the next message read.
    passed_over_before_the_next_read: u64,
    #[cfg(any(target_os = "linux", target_os = "windows"))]
    cpu_read_vulkan_device: Option<Arc<streamlib_consumer_rhi::ConsumerVulkanDevice>>,
}

/// A reader of one viewer's channel, opened from what `open_viewer` answered.
#[napi]
pub struct RuntimeViewerChannelReader {
    reader_state: Arc<Mutex<Option<RuntimeViewerReaderState>>>,
    output_port_viewer_wake: OutputPortViewerWake,
    writes_are_followed: Arc<AtomicBool>,
    the_reader_is_closed: Arc<AtomicBool>,
}

/// How long the thread that follows a viewer's writes waits for one before it checks the reader is still open.
const WAIT_FOR_A_WRITE_BEFORE_CHECKING_THE_READER_IS_OPEN: Duration = Duration::from_millis(100);

/// What `followWrites` calls: with `null` after each write, with the failure once the wait for writes fails.
type TellTheWindowAWriteCame = ThreadsafeFunction<(), (), (), Status, true, true>;

#[napi]
impl RuntimeViewerChannelReader {
    /// Subscribe to `channel` in the iceoryx2 domain at `iceoryx2DomainRoot` as `viewerNodeName`,
    /// reading the messages `viewerReads` names (`latest_message` or `every_message`, as `open_viewer`
    /// answered), woken through the event service `wakeService`, importing Image frames from
    /// `surfaceShareAddress` (`null` reads every message but an Image frame) as
    /// `howTheWindowReadsFrames` says.
    #[napi(constructor)]
    pub fn new(
        iceoryx2_domain_root: String,
        channel: String,
        wake_service: String,
        viewer_reads: String,
        surface_share_address: Option<String>,
        viewer_node_name: String,
        how_the_window_reads_frames: HowTheWindowReadsFrames,
    ) -> Result<Self> {
        let HowTheWindowReadsFrames { viewed_frame_read_by, window_graphics_card_uuid } = how_the_window_reads_frames;
        #[cfg(not(target_os = "windows"))]
        drop(window_graphics_card_uuid);
        let viewer_reads = match viewer_reads.as_str() {
            "latest_message" => OutputPortViewerReads::LatestMessage,
            "every_message" => OutputPortViewerReads::EveryMessage,
            other => return Err(Error::from_reason(format!("a viewer reads latest_message or every_message, not {other:?}"))),
        };
        #[cfg(any(target_os = "linux", target_os = "windows"))]
        let viewed_frame_read_by = viewed_frame_read_by_named(&viewed_frame_read_by)?;
        #[cfg(any(target_os = "linux", target_os = "windows"))]
        let gpu_pool_frame_importer =
            surface_share_address.clone().map(|address| GpuPoolFrameImporterOfAViewer::new(address, viewed_frame_read_by));
        // Every macOS frame crosses as an IOSurface, whatever reading the caller names.
        #[cfg(target_os = "macos")]
        drop(viewed_frame_read_by);
        #[cfg(target_os = "macos")]
        let gpu_pool_frame_importer = surface_share_address.map(GpuPoolFrameImporterOfAViewer::new);
        let output_port_viewer_reader = OutputPortViewerReader::subscribe(
            std::path::Path::new(&iceoryx2_domain_root),
            &channel,
            &wake_service,
            &viewer_node_name,
            viewer_reads,
        )
        .map_err(|refusal| Error::from_reason(format!("the viewer could not subscribe to {channel}: {refusal:?}")))?;
        let output_port_viewer_wake = output_port_viewer_reader.wake();
        Ok(Self {
            output_port_viewer_wake,
            writes_are_followed: Arc::new(AtomicBool::new(false)),
            the_reader_is_closed: Arc::new(AtomicBool::new(false)),
            reader_state: Arc::new(Mutex::new(Some(RuntimeViewerReaderState {
                output_port_viewer_reader,
                gpu_pool_frame_importer,
                #[cfg(any(target_os = "linux", target_os = "windows"))]
                surface_share_address,
                #[cfg(any(target_os = "linux", target_os = "windows"))]
                viewed_frame_read_by,
                #[cfg(target_os = "windows")]
                window_graphics_card_uuid,
                held_image_frames_by_id: BTreeMap::new(),
                next_held_frame_id: 1,
                passed_over_before_the_next_read: 0,
                #[cfg(any(target_os = "linux", target_os = "windows"))]
                cpu_read_vulkan_device: None,
            }))),
        })
    }

    /// The latest message the port's node wrote since the previous read, or `null` when none came;
    /// read off the event loop, because a pool slot's first import waits on the runtime.
    #[napi(ts_return_type = "Promise<RuntimeViewerMessageRead | null>")]
    pub fn read_latest_message(&self) -> AsyncTask<ReadTheLatestViewerMessage> {
        AsyncTask::new(ReadTheLatestViewerMessage { reader_state: Arc::clone(&self.reader_state) })
    }

    /// Every message the port's node wrote since the previous read, oldest first, each counting the
    /// messages lost ahead of it; empty when none came. For a viewer opened to read every message: a
    /// Channels port, whose messages name no Image frame to hold.
    #[napi(ts_return_type = "Promise<RuntimeViewerMessageRead[]>")]
    pub fn read_every_message(&self) -> AsyncTask<ReadEveryViewerMessage> {
        AsyncTask::new(ReadEveryViewerMessage { reader_state: Arc::clone(&self.reader_state) })
    }

    /// Release the frame `heldFrameId` so the runtime may reuse its pool slot; a frame already
    /// released is ignored.
    #[napi]
    pub fn release_held_image_frame(&self, held_frame_id: u32) {
        if let Some(reader_state) = self.reader_state.lock().as_mut() {
            reader_state.held_image_frames_by_id.remove(&held_frame_id);
        }
    }

    /// Call `tellAWriteCame` with `null` after each write the port's node makes, from a thread of
    /// the reader's own, until `close`; it is called once with the failure when the wait fails. A
    /// reader's writes are followed once, so a second call is refused.
    #[napi(ts_args_type = "tellAWriteCame: (failure: Error | null) => void")]
    pub fn follow_writes(&self, tell_a_write_came: TellTheWindowAWriteCame) -> Result<()> {
        if self.writes_are_followed.swap(true, Ordering::SeqCst) {
            return Err(Error::from_reason("this viewer's writes are already followed"));
        }
        let output_port_viewer_wake = self.output_port_viewer_wake.clone();
        let the_reader_is_closed = Arc::clone(&self.the_reader_is_closed);
        std::thread::Builder::new()
            .name("tato-studio-viewer-follows-writes".to_owned())
            .spawn(move || {
                while !the_reader_is_closed.load(Ordering::SeqCst) {
                    match output_port_viewer_wake.wait_for_a_write(WAIT_FOR_A_WRITE_BEFORE_CHECKING_THE_READER_IS_OPEN) {
                        Ok(false) => {}
                        Ok(true) => {
                            if the_reader_is_closed.load(Ordering::SeqCst) {
                                return;
                            }
                            tell_a_write_came.call(Ok(()), ThreadsafeFunctionCallMode::NonBlocking);
                        }
                        Err(wait_failure) => {
                            tell_a_write_came.call(
                                Err(Error::new(Status::GenericFailure, format!("the viewer stopped hearing writes: {wait_failure}"))),
                                ThreadsafeFunctionCallMode::NonBlocking,
                            );
                            return;
                        }
                    }
                }
            })
            .map_err(|spawn_failure| Error::from_reason(format!("the thread that follows the viewer's writes did not start: {spawn_failure}")))?;
        Ok(())
    }

    /// Stop following writes, and release every held frame and the channel's reserved slot.
    #[napi]
    pub fn close(&self) {
        self.the_reader_is_closed.store(true, Ordering::SeqCst);
        self.reader_state.lock().take();
    }
}

/// A graphics card of this machine, as Chromium and the runtime each name it.
#[napi(object)]
pub struct GraphicsCardOfThisMachine {
    /// The card's name, as its driver reports it.
    pub name: String,
    /// The card's Vulkan device UUID in lowercase hex, which the runtime states for a frame on it.
    pub device_uuid: String,
    /// What Chromium's `--use-adapter-luid` takes to draw on the card: `<high part>,<low part>`.
    pub chromium_adapter_luid: String,
}

/// Windows: the machine's graphics cards in the order a runtime tries them, so the first is the one
/// it renders on; empty on macOS and Linux.
#[napi]
pub fn graphics_cards_in_the_order_a_runtime_tries_them() -> Result<Vec<GraphicsCardOfThisMachine>> {
    #[cfg(target_os = "windows")]
    {
        Ok(streamlib_consumer_rhi::windows_graphics_cards_in_the_order_a_runtime_tries_them()
            .map_err(|refusal| Error::from_reason(refusal.to_string()))?
            .into_iter()
            .map(|card| GraphicsCardOfThisMachine {
                name: card.device_name,
                device_uuid: streamlib_consumer_rhi::lowercase_hex_of_vulkan_device_uuid(card.device_uuid),
                chromium_adapter_luid: chromium_adapter_luid_of(card.adapter_luid),
            })
            .collect())
    }
    #[cfg(not(target_os = "windows"))]
    Ok(Vec::new())
}

/// `adapter_luid`, a Windows `LUID` with its unsigned low half first, as Chromium reads one.
#[cfg(any(target_os = "windows", test))]
fn chromium_adapter_luid_of(adapter_luid: [u8; 8]) -> String {
    let [l0, l1, l2, l3, h0, h1, h2, h3] = adapter_luid;
    format!("{},{}", i32::from_ne_bytes([h0, h1, h2, h3]), u32::from_ne_bytes([l0, l1, l2, l3]))
}

/// The reading `viewed_frame_read_by_wire_name` names, or why it is not one the runtime offers.
#[cfg(any(target_os = "linux", target_os = "windows"))]
fn viewed_frame_read_by_named(viewed_frame_read_by_wire_name: &str) -> Result<streamlib_surface_client::ViewedFrameReadBy> {
    streamlib_surface_client::ViewedFrameReadBy::from_wire_name(viewed_frame_read_by_wire_name).ok_or_else(|| {
        Error::from_reason(format!("a viewer's frames are read by display_import or cpu_read, not {viewed_frame_read_by_wire_name:?}"))
    })
}

/// One `readLatestMessage`, run on libuv's thread pool.
pub struct ReadTheLatestViewerMessage {
    reader_state: Arc<Mutex<Option<RuntimeViewerReaderState>>>,
}

/// What a read found, before it becomes JavaScript values.
pub struct ViewerMessageReadOffTheEventLoop {
    message_layout: &'static str,
    timestamp_ns: i64,
    skipped_since_last_read: u64,
    image_frame: Option<ImageFrameReadOffTheEventLoop>,
    payload: Option<Vec<u8>>,
    starts_group: bool,
    descriptor_reading: DescriptorReadingOfAMessage,
}

/// What a message's descriptor states of its layout, beside its payload.
#[derive(Default)]
pub struct DescriptorReadingOfAMessage {
    channels_block: Option<RuntimeViewerChannelsBlock>,
    packets_codec: Option<String>,
    array_attributes: Option<Vec<RuntimeViewerArrayAttribute>>,
    records_json: Option<String>,
    unreadable_because: Option<String>,
}

pub struct ImageFrameReadOffTheEventLoop {
    held_frame_id: u32,
    width: u32,
    height: u32,
    format_wire_name: String,
    bytes_per_row: u64,
    dma_buf_planes: Option<Vec<RuntimeViewerDmaBufPlane>>,
    dma_buf_drm_format_modifier: Option<u64>,
    cpu_read_bytes: Option<Vec<u8>>,
    io_surface_pointer: Option<usize>,
    nt_handle: Option<usize>,
    color: PictureColorOfTheFrame,
}

impl Task for ReadTheLatestViewerMessage {
    type Output = Option<ViewerMessageReadOffTheEventLoop>;
    type JsValue = Option<RuntimeViewerMessageRead>;

    fn compute(&mut self) -> Result<Self::Output> {
        let mut reader_state_guard = self.reader_state.lock();
        let Some(reader_state) = reader_state_guard.as_mut() else {
            return Err(Error::from_reason("the viewer's channel reader is closed"));
        };
        let Some(message) = reader_state
            .output_port_viewer_reader
            .read_the_latest_message()
            .map_err(Error::from_reason)?
        else {
            return Ok(None);
        };
        let latest = the_latest_message_read_past_recycled_frames(
            reader_state,
            message,
            |reader_state| reader_state.output_port_viewer_reader.read_the_latest_message().map_err(MessageNotRead::Failed),
            read_the_message,
            MessageNotRead::was_recycled,
            |message| message.lost_since_last_read,
        )?;
        match latest {
            LatestMessageRead::Read(mut message_read, passed_over) => {
                let carried = std::mem::take(&mut reader_state.passed_over_before_the_next_read);
                message_read.skipped_since_last_read =
                    message_read.skipped_since_last_read.saturating_add(passed_over).saturating_add(carried);
                Ok(Some(message_read))
            }
            LatestMessageRead::NoneHeldYet(passed_over) => {
                reader_state.passed_over_before_the_next_read =
                    reader_state.passed_over_before_the_next_read.saturating_add(passed_over);
                Ok(None)
            }
        }
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output.map(runtime_viewer_message_read_of))
    }
}

/// How many newer messages a latest-message read tries after a recycled frame before it reads
/// nothing this time.
const NEWER_MESSAGES_TRIED_AFTER_A_RECYCLED_FRAME: usize = 3;

/// What a latest-message read came to, with how many messages it passed over, each with the
/// messages lost before it.
#[derive(Debug, PartialEq)]
enum LatestMessageRead<Read> {
    /// A message read.
    Read(Read, u64),
    /// Every message tried had its frame recycled before the viewer held it: the node writes a
    /// newer one, which a later read takes.
    NoneHeldYet(u64),
}

/// Read `message`, or, when its frame was recycled before the viewer held it, a newer one the
/// node has written since: a latest-message read moves on past a recycled frame rather than end.
/// With nothing newer written yet, or after `NEWER_MESSAGES_TRIED_AFTER_A_RECYCLED_FRAME` newer
/// ones all recycled, it reads nothing this time. Any other refusal stands.
fn the_latest_message_read_past_recycled_frames<State, Message, Read, NotRead>(
    state: &mut State,
    message: Message,
    mut read_a_newer_message: impl FnMut(&mut State) -> std::result::Result<Option<Message>, NotRead>,
    mut read: impl FnMut(&mut State, Message) -> std::result::Result<Read, NotRead>,
    was_recycled: impl Fn(&NotRead) -> bool,
    lost_before: impl Fn(&Message) -> u64,
) -> std::result::Result<LatestMessageRead<Read>, NotRead> {
    let mut message = message;
    let mut passed_over = 0_u64;
    for newer_messages_tried in 0..=NEWER_MESSAGES_TRIED_AFTER_A_RECYCLED_FRAME {
        let lost_before_this_one = lost_before(&message);
        let not_read = match read(state, message) {
            Ok(message_read) => return Ok(LatestMessageRead::Read(message_read, passed_over)),
            Err(not_read) => not_read,
        };
        if !was_recycled(&not_read) {
            return Err(not_read);
        }
        passed_over = passed_over.saturating_add(lost_before_this_one).saturating_add(1);
        if newer_messages_tried == NEWER_MESSAGES_TRIED_AFTER_A_RECYCLED_FRAME {
            break;
        }
        let Some(newer) = read_a_newer_message(state)? else {
            break;
        };
        message = newer;
    }
    Ok(LatestMessageRead::NoneHeldYet(passed_over))
}

/// One `readEveryMessage`, run on libuv's thread pool.
pub struct ReadEveryViewerMessage {
    reader_state: Arc<Mutex<Option<RuntimeViewerReaderState>>>,
}

impl Task for ReadEveryViewerMessage {
    type Output = Vec<ViewerMessageReadOffTheEventLoop>;
    type JsValue = Vec<RuntimeViewerMessageRead>;

    fn compute(&mut self) -> Result<Self::Output> {
        let mut reader_state_guard = self.reader_state.lock();
        let Some(reader_state) = reader_state_guard.as_mut() else {
            return Err(Error::from_reason("the viewer's channel reader is closed"));
        };
        let messages = reader_state.output_port_viewer_reader.read_every_message().map_err(Error::from_reason)?;
        messages.into_iter().map(|message| read_the_message(reader_state, message).map_err(Error::from)).collect()
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output.into_iter().map(runtime_viewer_message_read_of).collect())
    }
}

/// `message` as the JavaScript object a read resolves with.
fn runtime_viewer_message_read_of(message: ViewerMessageReadOffTheEventLoop) -> RuntimeViewerMessageRead {
    RuntimeViewerMessageRead {
        message_layout: message.message_layout.to_owned(),
        timestamp_ns: message.timestamp_ns,
        skipped_since_last_read: message.skipped_since_last_read as f64,
        payload: message.payload.map(Buffer::from),
        starts_group: message.starts_group,
        channels_block: message.descriptor_reading.channels_block,
        packets_codec: message.descriptor_reading.packets_codec,
        array_attributes: message.descriptor_reading.array_attributes,
        records_json: message.descriptor_reading.records_json,
        unreadable_because: message.descriptor_reading.unreadable_because,
        image_frame: message.image_frame.map(|image_frame| RuntimeViewerImageFrame {
            held_frame_id: image_frame.held_frame_id,
            width: image_frame.width,
            height: image_frame.height,
            electron_pixel_format: electron_pixel_format_of(&image_frame.format_wire_name).map(str::to_owned),
            format_wire_name: image_frame.format_wire_name,
            bytes_per_row: saturating_u32(image_frame.bytes_per_row),
            dma_buf_modifier: image_frame.dma_buf_drm_format_modifier.map(|modifier| modifier.to_string()),
            dma_buf_planes: image_frame.dma_buf_planes,
            cpu_read_bytes: image_frame.cpu_read_bytes.map(Buffer::from),
            io_surface: image_frame
                .io_surface_pointer
                .map(|pointer| Buffer::from(pointer.to_ne_bytes().to_vec())),
            nt_handle: image_frame.nt_handle.map(|handle| Buffer::from(handle.to_ne_bytes().to_vec())),
            color_space_id: u32::from(image_frame.color.color_space_id),
            color_space_name: image_frame.color.color_space.map(|space| space.name.to_owned()),
            color_space_encoding: image_frame
                .color
                .color_space
                .and_then(|space| ocio_encoding_words_of(space.encoding))
                .map(str::to_owned),
            holds_8_bit_channels: image_frame.color.holds_8_bit_channels,
        }),
    }
}

/// Electron's `sharedTexture` pixel format for a runtime wire format it can import: a pixel buffer's
/// format, or a GPU pool slot's texture format.
fn electron_pixel_format_of(format_wire_name: &str) -> Option<&'static str> {
    match format_wire_name {
        "bgra32" | "bgra8_unorm" | "bgra8_unorm_srgb" => Some("bgra"),
        "rgba32" | "rgba8_unorm" | "rgba8_unorm_srgb" => Some("rgba"),
        "rgba16_float" => Some("rgbaf16"),
        "nv12" => Some("nv12"),
        _ => None,
    }
}

fn saturating_u32(value: u64) -> u32 {
    u32::try_from(value).unwrap_or(u32::MAX)
}

fn message_layout_of(descriptor_kind: Option<DataChannelPayloadDescriptorKind>) -> &'static str {
    match descriptor_kind {
        Some(DataChannelPayloadDescriptorKind::ImageFrame | DataChannelPayloadDescriptorKind::GpuPoolSlotFrame) => "image_frame",
        Some(DataChannelPayloadDescriptorKind::ChannelsBlock) => "channels_block",
        Some(DataChannelPayloadDescriptorKind::PacketsUnit) => "packets_unit",
        Some(DataChannelPayloadDescriptorKind::RecordsMessage) => "records_message",
        Some(DataChannelPayloadDescriptorKind::ArrayFrame) => "array_frame",
        Some(DataChannelPayloadDescriptorKind::BundleFrame) => "bundle_frame",
        Some(DataChannelPayloadDescriptorKind::Bytes) | None => "bytes",
    }
}

/// Why a message was not read: its frame was recycled before the viewer held it, so the node
/// writes a newer one; the runtime refused its frame otherwise; or any other failure.
#[derive(Debug)]
enum MessageNotRead {
    FrameRecycled(String),
    FrameRefused(String),
    Failed(String),
}

impl MessageNotRead {
    fn was_recycled(&self) -> bool {
        matches!(self, Self::FrameRecycled(_))
    }
}

impl From<Error> for MessageNotRead {
    fn from(failure: Error) -> Self {
        Self::Failed(failure.reason.clone())
    }
}

impl From<GpuPoolFrameHoldRefusal> for MessageNotRead {
    fn from(refusal: GpuPoolFrameHoldRefusal) -> Self {
        match refusal {
            GpuPoolFrameHoldRefusal::Recycled(words) => Self::FrameRecycled(words),
            GpuPoolFrameHoldRefusal::Refused(words) => Self::FrameRefused(words),
        }
    }
}

impl From<MessageNotRead> for Error {
    fn from(not_read: MessageNotRead) -> Self {
        match not_read {
            MessageNotRead::FrameRecycled(words) | MessageNotRead::FrameRefused(words) | MessageNotRead::Failed(words) => {
                Error::from_reason(words)
            }
        }
    }
}

fn read_the_message(
    reader_state: &mut RuntimeViewerReaderState,
    message: MessageReadFromAReservedSlot,
) -> std::result::Result<ViewerMessageReadOffTheEventLoop, MessageNotRead> {
    let descriptor_kind = message.payload_descriptor.known_kind().ok();
    let message_layout = message_layout_of(descriptor_kind);
    let (image_frame_slot, image_frame_descriptor) = match descriptor_kind {
        Some(DataChannelPayloadDescriptorKind::ImageFrame) => {
            let descriptor = ImageFrameDescriptorBody::from_descriptor_body(&message.payload_descriptor.body);
            (Some(descriptor.slot), Some(descriptor))
        }
        Some(DataChannelPayloadDescriptorKind::GpuPoolSlotFrame) => (
            Some(streamlib_ipc_types::GpuPoolSlotFrameDescriptorBody::from_descriptor_body(&message.payload_descriptor.body)),
            None,
        ),
        _ => (None, None),
    };
    let image_frame = match image_frame_slot {
        Some(slot) => Some(hold_and_describe_the_image_frame(reader_state, slot, image_frame_descriptor.as_ref())?),
        None => None,
    };
    let descriptor_reading = descriptor_reading_of(descriptor_kind, &message.payload_descriptor.body, &message.payload);
    Ok(ViewerMessageReadOffTheEventLoop {
        message_layout,
        timestamp_ns: message.timestamp_ns,
        skipped_since_last_read: message.lost_since_last_read,
        payload: image_frame.is_none().then_some(message.payload),
        image_frame,
        starts_group: message.group_boundary == MessageGroupBoundary::StartsGroup,
        descriptor_reading,
    })
}

/// What the descriptor of a message of `descriptor_kind` states beside `payload`.
fn descriptor_reading_of(
    descriptor_kind: Option<DataChannelPayloadDescriptorKind>,
    descriptor_body: &[u8; streamlib_ipc_types::DATA_CHANNEL_PAYLOAD_DESCRIPTOR_BODY_BYTES],
    payload: &[u8],
) -> DescriptorReadingOfAMessage {
    match descriptor_kind {
        Some(DataChannelPayloadDescriptorKind::ChannelsBlock) => {
            let block = ChannelsBlockDescriptorBody::from_descriptor_body(descriptor_body);
            let sample_type = ChannelsBlockSampleType::from_wire(block.sample_type);
            let unreadable_because = match (sample_type, block.planar_payload_byte_len()) {
                (None, _) => Some(format!("the block's sample type {} is not one this Viewer knows", block.sample_type)),
                (Some(_), Some(expected)) if expected == payload.len() => None,
                (Some(_), _) => Some(format!(
                    "the block states {} channels of {} samples, which its {}-byte payload does not hold",
                    block.channel_count,
                    block.samples_per_channel,
                    payload.len()
                )),
            };
            DescriptorReadingOfAMessage {
                channels_block: Some(RuntimeViewerChannelsBlock {
                    start_sample: block.start_sample as f64,
                    sample_rate: block.sample_rate,
                    channel_count: block.channel_count,
                    samples_per_channel: block.samples_per_channel,
                    sample_type: sample_type.map(|sample_type| match sample_type {
                        ChannelsBlockSampleType::F32 => "f32".to_owned(),
                        ChannelsBlockSampleType::F64 => "f64".to_owned(),
                    }),
                }),
                unreadable_because,
                ..DescriptorReadingOfAMessage::default()
            }
        }
        Some(DataChannelPayloadDescriptorKind::PacketsUnit) => DescriptorReadingOfAMessage {
            packets_codec: Some(PacketsUnitDescriptorBody::from_descriptor_body(descriptor_body).codec),
            ..DescriptorReadingOfAMessage::default()
        },
        Some(DataChannelPayloadDescriptorKind::ArrayFrame) => {
            match array_frame_attribute_table_of(ArrayFrameDescriptorBody::from_descriptor_body(descriptor_body), payload) {
                Ok(attribute_rows) => DescriptorReadingOfAMessage {
                    array_attributes: Some(
                        attribute_rows
                            .into_iter()
                            .map(|row| {
                                let (residency, payload_byte_offset, byte_len) = match row.residency {
                                    ArrayFrameAttributeResidency::Cpu { payload_byte_offset, byte_len } => {
                                        ("cpu", Some(payload_byte_offset as f64), Some(byte_len as f64))
                                    }
                                    ArrayFrameAttributeResidency::GpuPoolSlot(_) => ("gpu", None, None),
                                };
                                RuntimeViewerArrayAttribute {
                                    name: row.name,
                                    dtype: row.dtype,
                                    shape: row.shape.into_iter().map(|dimension| dimension as f64).collect(),
                                    residency: residency.to_owned(),
                                    payload_byte_offset,
                                    byte_len,
                                }
                            })
                            .collect(),
                    ),
                    ..DescriptorReadingOfAMessage::default()
                },
                Err(refusal) => DescriptorReadingOfAMessage {
                    unreadable_because: Some(refusal.to_string()),
                    ..DescriptorReadingOfAMessage::default()
                },
            }
        }
        Some(DataChannelPayloadDescriptorKind::RecordsMessage) => match records_json_of(payload) {
            Ok(records_json) => DescriptorReadingOfAMessage { records_json: Some(records_json), ..DescriptorReadingOfAMessage::default() },
            Err(unreadable_because) => DescriptorReadingOfAMessage {
                unreadable_because: Some(unreadable_because),
                ..DescriptorReadingOfAMessage::default()
            },
        },
        Some(DataChannelPayloadDescriptorKind::BundleFrame) => DescriptorReadingOfAMessage {
            unreadable_because: Some("this Viewer does not read a Bundle frame's members".to_owned()),
            ..DescriptorReadingOfAMessage::default()
        },
        _ => DescriptorReadingOfAMessage::default(),
    }
}

/// A Records payload, the runtime's msgpack encoding of one keyed map, as JSON text.
fn records_json_of(payload: &[u8]) -> std::result::Result<String, String> {
    let record: serde_json::Value = rmp_serde::from_slice(payload)
        .map_err(|refusal| format!("the record's msgpack did not decode: {refusal}"))?;
    serde_json::to_string(&record).map_err(|refusal| format!("the record did not encode as JSON: {refusal}"))
}

const NO_SURFACE_SHARE_ADDRESS_REFUSAL: &str =
    "the runtime named no surface-sharing address for this viewer, so its Image frames cannot be imported";

/// What a display-import viewer does with a frame its display hold answered: `held_format` is the
/// held frame's format, `None` when the runtime refused the hold.
#[cfg(any(target_os = "linux", target_os = "windows", test))]
#[derive(Debug, PartialEq, Eq)]
enum AfterADisplayHold {
    /// The frame is in a format Electron imports: hand it over.
    HandItOver,
    /// The hold was refused, or the frame is in a format Electron cannot import, which the runtime
    /// may refuse to copy for a display at all: ask for the frame again as rows the CPU reads.
    AskForACpuRead,
}

#[cfg(any(target_os = "linux", target_os = "windows", test))]
fn after_a_display_hold(held_format: Option<&str>) -> AfterADisplayHold {
    match held_format {
        Some(format_wire_name) if electron_pixel_format_of(format_wire_name).is_some() => AfterADisplayHold::HandItOver,
        _ => AfterADisplayHold::AskForACpuRead,
    }
}

/// What a display-import viewer does with the CPU read it asked for after a display hold, which
/// `display_was_refused` says was refused or held in a format Electron cannot import.
#[cfg(any(target_os = "linux", target_os = "windows", test))]
#[derive(Debug, PartialEq, Eq)]
enum AfterACpuReadInPlaceOfADisplayHold {
    /// The frame's format is why the display hold could not be shown: hand the CPU read over, and
    /// ask every later frame of the viewer as a CPU read.
    HandItOverAndReadByTheCpuFromNowOn,
    /// The display hold was refused for a frame in a format Electron imports, so the format is not
    /// why: the refusal stands, and the viewer keeps asking for display imports.
    TheDisplayRefusalStands,
}

#[cfg(any(target_os = "linux", target_os = "windows", test))]
fn after_a_cpu_read_in_place_of_a_display_hold(display_was_refused: bool, cpu_read_format: &str) -> AfterACpuReadInPlaceOfADisplayHold {
    if display_was_refused && electron_pixel_format_of(cpu_read_format).is_some() {
        AfterACpuReadInPlaceOfADisplayHold::TheDisplayRefusalStands
    } else {
        AfterACpuReadInPlaceOfADisplayHold::HandItOverAndReadByTheCpuFromNowOn
    }
}

/// Whether the window can import `held`'s memory: on Windows a frame on a graphics card other than
/// the window's never reaches Chromium, which would read another card's memory.
#[cfg(target_os = "windows")]
fn the_window_is_drawn_on_the_graphics_card_of(held: &GpuPoolFrameHeldByAViewer, reader_state: &RuntimeViewerReaderState) -> bool {
    let Some((_, exporting_device_uuid)) = held.pool_slot().d3d11_texture_and_its_device_uuid() else {
        return false;
    };
    reader_state.window_graphics_card_uuid.as_deref()
        == Some(streamlib_consumer_rhi::lowercase_hex_of_vulkan_device_uuid(exporting_device_uuid).as_str())
}

/// Linux hands Chromium every DMA-BUF the runtime answers.
#[cfg(target_os = "linux")]
fn the_window_is_drawn_on_the_graphics_card_of(_held: &GpuPoolFrameHeldByAViewer, _reader_state: &RuntimeViewerReaderState) -> bool {
    true
}

/// Hold the frame `slot` names in memory Electron's window can be handed: a display-import viewer
/// asks for a CPU read when the display hold cannot be shown, as [`after_a_display_hold`] and
/// [`after_a_cpu_read_in_place_of_a_display_hold`] decide.
#[cfg(any(target_os = "linux", target_os = "windows"))]
fn hold_the_frame_in_memory_the_window_reads(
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
    let held_format = held_or_refused
        .as_ref()
        .ok()
        .filter(|held| the_window_is_drawn_on_the_graphics_card_of(held, reader_state))
        .map(|held| held.pool_slot().format_wire_name());
    if after_a_display_hold(held_format) == AfterADisplayHold::HandItOver {
        return held_or_refused;
    }
    let display_refusal = held_or_refused.err();
    // A Windows graphics card that shares no memory with Direct3D refuses every frame alike, where
    // a Linux refusal may be the frame's own.
    let every_later_frame_is_read_by_the_cpu =
        cfg!(windows) && matches!(display_refusal, Some(GpuPoolFrameHoldRefusal::Refused(_)));
    let surface_share_address = reader_state
        .surface_share_address
        .clone()
        .ok_or_else(|| GpuPoolFrameHoldRefusal::Refused(NO_SURFACE_SHARE_ADDRESS_REFUSAL.to_owned()))?;
    let cpu_read_frame_importer =
        GpuPoolFrameImporterOfAViewer::new(surface_share_address, streamlib_surface_client::ViewedFrameReadBy::CpuRead);
    let cpu_held = cpu_read_frame_importer
        .hold_the_frame(slot)
        .map_err(|cpu_read_refusal| display_refusal.clone().unwrap_or(cpu_read_refusal))?;
    let display_was_refused = display_refusal.is_some() && !every_later_frame_is_read_by_the_cpu;
    match (after_a_cpu_read_in_place_of_a_display_hold(display_was_refused, cpu_held.pool_slot().format_wire_name()), display_refusal) {
        (AfterACpuReadInPlaceOfADisplayHold::TheDisplayRefusalStands, Some(display_refusal)) => Err(display_refusal),
        _ => {
            reader_state.gpu_pool_frame_importer = Some(cpu_read_frame_importer);
            reader_state.viewed_frame_read_by = streamlib_surface_client::ViewedFrameReadBy::CpuRead;
            Ok(cpu_held)
        }
    }
}

/// The first plane's rows of `pool_slot`, whose memory crossed as an opaque handle, copied: the GPU
/// that exported them is opened into `cpu_read_vulkan_device` on the viewer's first such read.
#[cfg(any(target_os = "linux", target_os = "windows"))]
fn rows_read_by_the_cpu(
    cpu_read_vulkan_device: &mut Option<Arc<streamlib_consumer_rhi::ConsumerVulkanDevice>>,
    pool_slot: &streamlib_gpu_frame_import_client::GpuPoolSlotOfAViewer,
) -> Result<Vec<u8>> {
    let device = match cpu_read_vulkan_device {
        Some(device) => device,
        None => {
            let exporting_device_uuid = pool_slot
                .opaque_handle_exporting_device_uuid()
                .ok_or_else(|| Error::from_reason("the pool slot's opaque-handle memory names no exporting device"))?;
            let device = streamlib_consumer_rhi::ConsumerVulkanDevice::new_on_the_device_the_runtime_named(exporting_device_uuid)
                .map_err(|refusal| {
                    Error::from_reason(format!("the viewer could not open the runtime's GPU to read the frame: {refusal}"))
                })?;
            cpu_read_vulkan_device.insert(Arc::new(device))
        }
    };
    Ok(pool_slot.bytes_for_a_cpu_read(device).map_err(Error::from_reason)?.to_vec())
}

/// The rows of `iosurface`, `bytes_per_row` apart for `height` rows, copied under a read-only lock,
/// which waits for the GPU's writes to it.
#[cfg(target_os = "macos")]
fn rows_copied_from(iosurface: &objc2_io_surface::IOSurfaceRef, height: u32) -> std::result::Result<Vec<u8>, String> {
    use objc2_io_surface::IOSurfaceLockOptions;
    // SAFETY: a null seed is allowed, and the lock is released below on every path that took it.
    let locked = unsafe { iosurface.lock(IOSurfaceLockOptions::ReadOnly, std::ptr::null_mut()) };
    if locked != 0 {
        return Err(format!("the frame's IOSurface could not be locked for reading (kern_return {locked})"));
    }
    let byte_length = iosurface.bytes_per_row() * height as usize;
    // SAFETY: the locked surface's base address holds `bytes_per_row` × its height bytes, and the
    // pool slot checked its height holds `height` rows.
    let rows = unsafe { std::slice::from_raw_parts(iosurface.base_address().as_ptr().cast::<u8>(), byte_length) }.to_vec();
    // SAFETY: as for the lock.
    unsafe { iosurface.unlock(IOSurfaceLockOptions::ReadOnly, std::ptr::null_mut()) };
    Ok(rows)
}

fn hold_and_describe_the_image_frame(
    reader_state: &mut RuntimeViewerReaderState,
    slot: streamlib_ipc_types::GpuPoolSlotFrameDescriptorBody,
    image_frame_descriptor: Option<&ImageFrameDescriptorBody>,
) -> std::result::Result<ImageFrameReadOffTheEventLoop, MessageNotRead> {
    #[cfg(any(target_os = "linux", target_os = "windows"))]
    let held = hold_the_frame_in_memory_the_window_reads(reader_state, slot)?;
    #[cfg(target_os = "macos")]
    let held = reader_state
        .gpu_pool_frame_importer
        .as_ref()
        .ok_or_else(|| Error::from_reason(NO_SURFACE_SHARE_ADDRESS_REFUSAL))?
        .hold_the_frame(slot)?;
    let pool_slot = held.pool_slot();
    let width = pool_slot.width();
    let height = pool_slot.height();
    let format_wire_name = pool_slot.format_wire_name().to_owned();
    let bytes_per_row = pool_slot.bytes_per_row();

    #[cfg(target_os = "linux")]
    let (dma_buf_planes, dma_buf_drm_format_modifier, cpu_read_bytes, io_surface_pointer) = {
        use std::os::fd::AsRawFd as _;
        match (pool_slot.dma_buf_planes(), pool_slot.dma_buf_drm_format_modifier()) {
            (Some(planes), Some(drm_format_modifier)) => {
                let planes = planes
                    .iter()
                    .map(|plane| RuntimeViewerDmaBufPlane {
                        fd: plane.fd.as_raw_fd(),
                        offset: saturating_u32(plane.offset),
                        stride: saturating_u32(plane.stride),
                        size: saturating_u32(plane.size),
                    })
                    .collect();
                (Some(planes), Some(drm_format_modifier), None, None::<usize>)
            }
            _ => (None, None, Some(rows_read_by_the_cpu(&mut reader_state.cpu_read_vulkan_device, pool_slot)?), None),
        }
    };

    #[cfg(target_os = "windows")]
    let (dma_buf_planes, dma_buf_drm_format_modifier, cpu_read_bytes, io_surface_pointer, nt_handle) = {
        use std::os::windows::io::AsRawHandle as _;
        let nt_handle =
            pool_slot.d3d11_texture_and_its_device_uuid().map(|(texture_handle, _)| texture_handle.as_raw_handle() as usize);
        let cpu_read_bytes = match nt_handle {
            Some(_) => None,
            None => Some(rows_read_by_the_cpu(&mut reader_state.cpu_read_vulkan_device, pool_slot)?),
        };
        (None::<Vec<RuntimeViewerDmaBufPlane>>, None::<u64>, cpu_read_bytes, None::<usize>, nt_handle)
    };
    #[cfg(not(target_os = "windows"))]
    let nt_handle = None::<usize>;

    #[cfg(target_os = "macos")]
    let (dma_buf_planes, dma_buf_drm_format_modifier, cpu_read_bytes, io_surface_pointer) = {
        let io_surface: &objc2_io_surface::IOSurfaceRef = pool_slot.iosurface();
        if electron_pixel_format_of(&format_wire_name).is_some() {
            (None::<Vec<RuntimeViewerDmaBufPlane>>, None::<u64>, None::<Vec<u8>>, Some(std::ptr::from_ref(io_surface) as usize))
        } else {
            (None, None, Some(rows_copied_from(io_surface, height).map_err(Error::from_reason)?), None)
        }
    };

    let held_frame_id = reader_state.next_held_frame_id;
    reader_state.next_held_frame_id = reader_state.next_held_frame_id.wrapping_add(1).max(1);
    reader_state.held_image_frames_by_id.insert(held_frame_id, held);
    Ok(ImageFrameReadOffTheEventLoop {
        held_frame_id,
        width,
        height,
        color: picture_color_of(image_frame_descriptor, &format_wire_name),
        format_wire_name,
        bytes_per_row,
        dma_buf_planes,
        dma_buf_drm_format_modifier,
        cpu_read_bytes,
        io_surface_pointer,
        nt_handle,
    })
}

#[cfg(test)]
mod tests;
