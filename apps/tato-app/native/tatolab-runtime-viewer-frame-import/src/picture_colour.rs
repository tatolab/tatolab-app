//! What an Image frame states of its colour, read from its descriptor through the runtime's own
//! tables: the colour space it names, by the id the runtime's table of colour space names gives
//! it, and whether its format holds 8 bits a channel.

use streamlib_ipc_types::ImageFrameDescriptorBody;
use tatolab_module_sdk::colour_space_names::{ColourSpaceEncoding, ColourSpaceName, colour_space_of_id};
use tatolab_module_sdk::module_host_payload_descriptor::ModuleHostImageFrame;

/// What a frame states of its colour: the colour space it names, and whether its format holds 8
/// bits a channel, each as the runtime's own tables state them.
#[derive(Debug, PartialEq, Eq)]
pub(crate) struct PictureColourOfTheFrame {
    pub(crate) colour_space_id: u16,
    pub(crate) colour_space: Option<&'static ColourSpaceName>,
    pub(crate) holds_8_bit_channels: Option<bool>,
}

/// What a frame of `format_wire_name` states of its colour: an Image frame's descriptor names its
/// colour space and format, and a bare pool slot's frame only its format, by its wire name.
pub(crate) fn picture_colour_of(image_frame_descriptor: Option<&ImageFrameDescriptorBody>, format_wire_name: &str) -> PictureColourOfTheFrame {
    let holds_8_bit_channels_by_wire_name =
        || ModuleHostImageFrame::texture_format_of_the_wire_name(format_wire_name).and_then(ModuleHostImageFrame::texture_format_is_8_bit);
    match image_frame_descriptor {
        Some(descriptor) => PictureColourOfTheFrame {
            colour_space_id: descriptor.colour_space,
            colour_space: colour_space_of_id(descriptor.colour_space),
            holds_8_bit_channels: ModuleHostImageFrame::texture_format_is_8_bit(descriptor.format).or_else(holds_8_bit_channels_by_wire_name),
        },
        None => PictureColourOfTheFrame { colour_space_id: 0, colour_space: None, holds_8_bit_channels: holds_8_bit_channels_by_wire_name() },
    }
}

/// `encoding` as OCIO's `encoding` attribute spells it; `None` for one this build cannot spell.
pub(crate) fn ocio_encoding_words_of(encoding: ColourSpaceEncoding) -> Option<&'static str> {
    match encoding {
        ColourSpaceEncoding::SceneLinear => Some("scene-linear"),
        ColourSpaceEncoding::DisplayLinear => Some("display-linear"),
        ColourSpaceEncoding::Log => Some("log"),
        ColourSpaceEncoding::SdrVideo => Some("sdr-video"),
        ColourSpaceEncoding::HdrVideo => Some("hdr-video"),
        ColourSpaceEncoding::EdrVideo => Some("edr-video"),
        ColourSpaceEncoding::Data => Some("data"),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::{ocio_encoding_words_of, picture_colour_of};
    use streamlib_ipc_types::{GpuPoolSlotFrameDescriptorBody, ImageFrameDescriptorBody, ImageFrameH273Colour};
    use tatolab_module_sdk::colour_space_names::colour_space_of_name;
    use tatolab_module_sdk::module_host_payload_descriptor::ModuleHostImageFrame;

    /// An Image frame's descriptor of `format_wire_name` naming the colour space `colour_space_id`,
    /// read back from its descriptor body bytes as the reader reads one.
    fn image_frame_descriptor(format_wire_name: &str, colour_space_id: u16) -> ImageFrameDescriptorBody {
        let written = ImageFrameDescriptorBody {
            slot: GpuPoolSlotFrameDescriptorBody::from_descriptor_body(&[0; streamlib_ipc_types::DATA_CHANNEL_PAYLOAD_DESCRIPTOR_BODY_BYTES]),
            width: 64,
            height: 32,
            format: ModuleHostImageFrame::texture_format_of_the_wire_name(format_wire_name).unwrap(),
            colour: ImageFrameH273Colour::UNSPECIFIED,
            colour_space: colour_space_id,
        };
        ImageFrameDescriptorBody::from_descriptor_body(&written.to_descriptor_body())
    }

    #[test]
    fn an_image_frame_states_the_colour_space_it_names_and_whether_it_is_8_bit_from_the_runtimes_tables() {
        let linear_rec709 = colour_space_of_name("Linear Rec.709 (sRGB)").unwrap();
        let float_linear = picture_colour_of(Some(&image_frame_descriptor("rgba16_float", linear_rec709.id)), "rgba16_float");
        assert_eq!(float_linear.colour_space_id, linear_rec709.id);
        assert_eq!(float_linear.colour_space.map(|space| space.name), Some("Linear Rec.709 (sRGB)"));
        assert_eq!(float_linear.colour_space.and_then(|space| ocio_encoding_words_of(space.encoding)), Some("scene-linear"));
        assert_eq!(float_linear.holds_8_bit_channels, Some(false));

        let srgb = colour_space_of_name("sRGB - Display").unwrap();
        let display = picture_colour_of(Some(&image_frame_descriptor("bgra8_unorm", srgb.id)), "bgra8_unorm");
        assert_eq!(display.colour_space.and_then(|space| ocio_encoding_words_of(space.encoding)), Some("sdr-video"));
        assert_eq!(display.holds_8_bit_channels, Some(true));
    }

    #[test]
    fn a_frame_naming_none_or_an_id_the_table_lacks_names_no_colour_space_and_a_pool_slot_frame_states_only_its_format() {
        let unnamed = picture_colour_of(Some(&image_frame_descriptor("rgba8_unorm", 0)), "rgba8_unorm");
        assert_eq!((unnamed.colour_space_id, unnamed.colour_space, unnamed.holds_8_bit_channels), (0, None, Some(true)));
        let newer = picture_colour_of(Some(&image_frame_descriptor("rgba32_float", u16::MAX)), "rgba32_float");
        assert_eq!((newer.colour_space_id, newer.colour_space, newer.holds_8_bit_channels), (u16::MAX, None, Some(false)));
        let pool_slot = picture_colour_of(None, "rgba16_float");
        assert_eq!((pool_slot.colour_space_id, pool_slot.colour_space, pool_slot.holds_8_bit_channels), (0, None, Some(false)));
        assert_eq!(picture_colour_of(None, "bgra32").holds_8_bit_channels, None, "a pixel buffer's wire name is not a format of the runtime's texture table");
    }
}
