//! The viewer addon's tests of what it reads off a message's descriptor and payload, and of how a
//! latest-message read moves past recycled frames.

use crate::{
    chromium_adapter_luid_of, descriptor_reading_of, electron_pixel_format_of, message_layout_of, records_json_of,
    GpuPoolFrameHoldRefusal, LatestMessageRead, MessageNotRead, the_latest_message_read_past_recycled_frames,
};
use crate::memory_the_window_reads_a_frame_in::{
    AfterACpuReadInPlaceOfADisplayHold, AfterADisplayHold, DISPLAY_REFUSALS_IN_A_ROW_THAT_END_DISPLAY_IMPORTS,
    after_a_cpu_read_in_place_of_a_display_hold, after_a_display_hold, why_the_window_cannot_import_the_texture,
};
use std::collections::VecDeque;
use streamlib_ipc_types::{
    ChannelsBlockDescriptorBody, DataChannelPayloadDescriptorKind, PacketsUnitDescriptorBody,
};

#[test]
fn a_records_payload_reads_as_the_json_of_its_keyed_map() {
    let payload = rmp_serde::to_vec_named(&serde_json::json!({"label": "face", "score": 0.5})).unwrap();
    assert_eq!(records_json_of(&payload).unwrap(), r#"{"label":"face","score":0.5}"#);
    assert!(records_json_of(&[0xc1]).unwrap_err().contains("did not decode"));
}

#[test]
fn a_channels_block_reads_its_layout_and_refuses_a_payload_too_short_for_it() {
    let body = ChannelsBlockDescriptorBody {
        start_sample: 96,
        sample_rate: 48_000,
        channel_count: 2,
        samples_per_channel: 2,
        sample_type: 0,
    }
    .to_descriptor_body();
    let reading = descriptor_reading_of(Some(DataChannelPayloadDescriptorKind::ChannelsBlock), &body, &[0; 16]);
    let block = reading.channels_block.unwrap();
    assert_eq!((block.start_sample, block.sample_rate, block.channel_count, block.sample_type.as_deref()), (96.0, 48_000, 2, Some("f32")));
    assert!(reading.unreadable_because.is_none());
    let short = descriptor_reading_of(Some(DataChannelPayloadDescriptorKind::ChannelsBlock), &body, &[0; 8]);
    assert!(short.unreadable_because.unwrap().contains("8-byte payload"));
}

#[test]
fn a_packets_unit_reads_its_codec() {
    let body = PacketsUnitDescriptorBody { codec: "avc1.64001f".to_owned() }.to_descriptor_body().unwrap();
    let reading = descriptor_reading_of(Some(DataChannelPayloadDescriptorKind::PacketsUnit), &body, &[1, 2, 3]);
    assert_eq!(reading.packets_codec.as_deref(), Some("avc1.64001f"));
}

#[test]
fn a_pool_slots_texture_format_imports_as_the_electron_format_of_its_byte_order() {
    assert_eq!(electron_pixel_format_of("rgba8_unorm"), Some("rgba"));
    assert_eq!(electron_pixel_format_of("rgba8_unorm_srgb"), Some("rgba"));
    assert_eq!(electron_pixel_format_of("bgra8_unorm"), Some("bgra"));
    assert_eq!(electron_pixel_format_of("rgba16_float"), Some("rgbaf16"));
    assert_eq!(electron_pixel_format_of("bgra32"), Some("bgra"));
    assert_eq!(electron_pixel_format_of("rgba32_float"), None);
}

/// Chromium's `--use-adapter-luid` is `<high part>,<low part>`, its high part signed and its low part
/// unsigned.
#[test]
fn a_graphics_cards_adapter_luid_reads_as_chromium_takes_it() {
    assert_eq!(chromium_adapter_luid_of([0x9e, 0xd4, 0, 0xf0, 1, 0, 0, 0]), "1,4026586270");
    assert_eq!(chromium_adapter_luid_of([7, 0, 0, 0, 0xff, 0xff, 0xff, 0xff]), "-1,7");
}

#[test]
fn a_display_hold_in_a_format_electron_imports_is_handed_over_and_any_other_asks_for_a_cpu_read() {
    assert_eq!(after_a_display_hold(Some("bgra8_unorm")), AfterADisplayHold::HandItOver);
    assert_eq!(after_a_display_hold(Some("r32_float")), AfterADisplayHold::AskForACpuRead);
    assert_eq!(after_a_display_hold(None), AfterADisplayHold::AskForACpuRead);
}

#[test]
fn only_a_frame_electron_cannot_import_moves_a_display_import_viewer_to_cpu_reads() {
    use AfterACpuReadInPlaceOfADisplayHold::{HandItOverAndReadByTheCpuFromNowOn, TheDisplayRefusalStands};
    assert_eq!(after_a_cpu_read_in_place_of_a_display_hold(false, "rg16_float", None), HandItOverAndReadByTheCpuFromNowOn);
    assert_eq!(after_a_cpu_read_in_place_of_a_display_hold(true, "r32_float", None), HandItOverAndReadByTheCpuFromNowOn);
    assert_eq!(after_a_cpu_read_in_place_of_a_display_hold(true, "rgba32", None), TheDisplayRefusalStands);
}

#[test]
fn a_viewer_copying_the_frames_the_runtime_refuses_keeps_asking_to_import_until_too_many_are_refused_in_a_row() {
    use AfterACpuReadInPlaceOfADisplayHold::{HandItOverAndReadByTheCpuFromNowOn, HandItOverThisTime};
    let after = |refusals_in_a_row| after_a_cpu_read_in_place_of_a_display_hold(true, "rgba32", Some(refusals_in_a_row));
    assert_eq!(after(1), HandItOverThisTime);
    assert_eq!(after(DISPLAY_REFUSALS_IN_A_ROW_THAT_END_DISPLAY_IMPORTS - 1), HandItOverThisTime);
    assert_eq!(after(DISPLAY_REFUSALS_IN_A_ROW_THAT_END_DISPLAY_IMPORTS), HandItOverAndReadByTheCpuFromNowOn);
}

#[test]
fn a_window_imports_a_texture_only_of_the_graphics_card_it_is_drawn_on() {
    let cannot = why_the_window_cannot_import_the_texture;
    assert_eq!(cannot(Some("94aa"), Some("94aa")), None);
    let on_another_card = cannot(Some("94aa"), Some("10bb")).unwrap();
    assert!(on_another_card.contains("94aa") && on_another_card.contains("10bb"), "{on_another_card}");
    assert!(cannot(Some("94aa"), None).is_some());
    assert!(cannot(None, Some("94aa")).is_some());
}

#[test]
fn a_bundle_frame_reads_as_a_bundle_whose_members_this_viewer_does_not_read() {
    let bundle_frame = Some(DataChannelPayloadDescriptorKind::BundleFrame);
    assert_eq!(message_layout_of(bundle_frame), "bundle_frame");
    let reading = descriptor_reading_of(bundle_frame, &[0; streamlib_ipc_types::DATA_CHANNEL_PAYLOAD_DESCRIPTOR_BODY_BYTES], &[]);
    assert!(reading.unreadable_because.unwrap().contains("Bundle frame"));
}

/// A message as its lost count and its name: `"recycled …"` is refused as recycled, `"broken …"`
/// refused otherwise, and any other read; what is written next is queued.
fn read_past_recycled(first: (u64, &str), written_after: &[(u64, &str)]) -> Result<LatestMessageRead<String>, String> {
    let mut written: VecDeque<(u64, String)> = written_after.iter().map(|(lost, name)| (*lost, name.to_string())).collect();
    the_latest_message_read_past_recycled_frames(
        &mut written,
        (first.0, first.1.to_owned()),
        |written| Ok(written.pop_front()),
        |_, (_, name)| {
            if name.starts_with("recycled") || name.starts_with("broken") { Err(format!("{name} was refused")) } else { Ok(name) }
        },
        |refusal| refusal.starts_with("recycled"),
        |(lost, _)| *lost,
    )
}

#[test]
fn a_recycled_frame_with_a_newer_one_written_is_skipped_for_it_with_what_was_lost_before_it() {
    assert_eq!(read_past_recycled((0, "recycled #68"), &[(0, "#69")]), Ok(LatestMessageRead::Read("#69".to_owned(), 1)));
    assert_eq!(
        read_past_recycled((2, "recycled #68"), &[(0, "recycled #69"), (1, "#71")]),
        Ok(LatestMessageRead::Read("#71".to_owned(), 4))
    );
    assert_eq!(read_past_recycled((3, "#68"), &[(0, "#69")]), Ok(LatestMessageRead::Read("#68".to_owned(), 0)));
}

#[test]
fn a_recycled_frame_with_nothing_newer_written_yet_reads_nothing_this_time_rather_than_end() {
    assert_eq!(read_past_recycled((2, "recycled #68"), &[]), Ok(LatestMessageRead::NoneHeldYet(3)));
    assert_eq!(
        read_past_recycled((0, "recycled #1"), &[(0, "recycled #2"), (0, "recycled #3"), (0, "recycled #4"), (0, "#5")]),
        Ok(LatestMessageRead::NoneHeldYet(4)),
        "past the newer messages tried, a later read takes up the rest"
    );
}

#[test]
fn any_other_refusal_stands() {
    assert_eq!(read_past_recycled((0, "broken #68"), &[(0, "#69")]), Err("broken #68 was refused".to_owned()));
    assert_eq!(read_past_recycled((0, "recycled #68"), &[(0, "broken #69"), (0, "#70")]), Err("broken #69 was refused".to_owned()));
}

#[test]
fn only_a_frame_refused_as_recycled_is_read_past() {
    let recycled = MessageNotRead::from(GpuPoolFrameHoldRefusal::Recycled("recycled".to_owned()));
    let refused = MessageNotRead::from(GpuPoolFrameHoldRefusal::Refused("refused".to_owned()));
    assert!(recycled.was_recycled());
    assert!(!refused.was_recycled());
    assert!(matches!(refused, MessageNotRead::FrameRefused(words) if words == "refused"));
}
