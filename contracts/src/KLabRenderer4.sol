// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IKLabArt3D {
    function render(bytes calldata data) external view returns (bytes memory);
}

interface IKLabViewer {
    function html(bytes calldata d) external view returns (bytes memory);
}

interface IKLabLooks {
    function lookAt(uint256 id, uint256 v) external view returns (bytes8 look, address by, uint32 time);
}

/// @title THE K.LAB renderer, fourth edition (update 6: rarity)
/// @notice The same art, 3D piece and words as KLabRenderer3 (it reuses its KLabArt3D and KLabViewer2),
/// with three permanent traits that make each K1N0's rarity readable and never move:
/// - Head: what its three coloured blocks are. Monochrome (all three one colour: at most 225 can ever
///   exist), Twin fronts (the two front blocks alike: at most 3,150), Echo centre (the centre repeats a
///   front block: at most 6,300) or Tri-colour (all three different).
/// - Number: Origin (#0), Signature (#8362), Genesis (#1-#100), Repdigit (#111, #2222...), Round
///   (#1000 ... #8000), Palindrome (#121, #4334...); other numbers have no Number trait.
/// - Revealed: when the K1N0 was born (its first look on-chain), against the launch time: Origin
///   (born before the launch: #0 and #1), Launch day, Launch week, Launch month, Year one, Later.
/// The look (effects, speed, motion, finish) is alive and anyone holding a K1N0 can change it for gas:
/// with lookTraits false it stays out of the attributes (marketplaces then rank rarity only on what never
/// changes) and is told in the description; with lookTraits true it is listed as before.
contract KLabRenderer4 {
    bytes private constant B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    IKLabArt3D public immutable art;
    IKLabViewer public immutable viewer;
    /// THE K.LAB (KLab), read for the time of a K1N0's first look
    IKLabLooks public immutable klab;
    /// The launch of the K1N0 Pass reveal (unix seconds): the start of "Launch day"
    uint256 public immutable launch;
    /// Whether the living look is listed among the attributes
    bool public immutable lookTraits;

    error BadLaunch();

    /// @param launch_ the reveal opening, unix SECONDS, in the future and within a year (a past time or a
    /// time in milliseconds would put every K1N0 in the wrong era for good)
    constructor(IKLabArt3D art_, IKLabViewer viewer_, IKLabLooks klab_, uint256 launch_, bool lookTraits_) {
        if (launch_ <= block.timestamp || launch_ > block.timestamp + 365 days) revert BadLaunch();
        art = art_;
        viewer = viewer_;
        klab = klab_;
        launch = launch_;
        lookTraits = lookTraits_;
    }

    /// @notice Same looks as KLabRenderer3: effect of the background (0-12), of the centre, front left,
    /// front right (0-8 each); byte 4: speed (bits 0-1), motion (bits 2-3), finish (bits 4-7);
    /// 3D view: yaw (int8, x2 degrees), pitch (20-89), zoom (60-190 %).
    function validLook(bytes8 l) external pure returns (bool) {
        if (uint8(l[0]) > 12) return false;
        for (uint256 i = 1; i < 4; i++) if (uint8(l[i]) > 8) return false;
        uint8 pitch = uint8(l[6]);
        uint8 zoom = uint8(l[7]);
        return pitch >= 20 && pitch <= 89 && zoom >= 60 && zoom <= 190;
    }

    function tokenURI(uint256 id, bytes calldata data, string calldata site) external view returns (string memory) {
        uint256 tlen = uint8(data[14]);
        uint256 looks = (uint256(uint8(data[12])) << 8) | uint8(data[13]);
        bytes memory json = abi.encodePacked(
            '{"name":"K1N0 #', _u(id),
            '","description":"', _description(id, data, data[15:15 + tlen], looks),
            '","image":"data:image/svg+xml;base64,', _b64(art.render(data)),
            '","animation_url":"data:text/html;base64,', _b64(viewer.html(abi.encodePacked(data, uint16(id)))),
            '","external_url":"', site, '/token?id=', _u(id),
            '","attributes":', _traits(id, data, looks), "}"
        );
        return string(abi.encodePacked("data:application/json;base64,", _b64(json)));
    }

    // ── Rarity (permanent) ────────────────────────────────────────────────

    /// @notice What the three coloured blocks of the head are (colours: background, centre, front left, front right)
    function head(bytes4 c) public pure returns (string memory) {
        uint8 ce = uint8(c[1]);
        uint8 l = uint8(c[2]);
        uint8 r = uint8(c[3]);
        if (ce == l && l == r) return "Monochrome";
        if (l == r) return "Twin fronts";
        if (ce == l || ce == r) return "Echo centre";
        return "Tri-colour";
    }

    /// @notice The kind of number, or "" for a number with no Number trait
    function numberKind(uint256 id) public pure returns (string memory) {
        if (id == 0) return "Origin";
        if (id == 8362) return "Signature";
        if (id <= 100) return "Genesis";
        if (_repdigit(id)) return "Repdigit";
        if (id % 1000 == 0) return "Round";
        if (_palindrome(id)) return "Palindrome";
        return "";
    }

    /// @notice When K1N0 #id was born, against the launch: Origin, Launch day, Launch week, Launch month, Year one, Later
    function revealed(uint256 id) public view returns (string memory) {
        (, , uint32 time) = klab.lookAt(id, 1);
        if (time < launch) return "Origin";
        uint256 d = time - launch;
        if (d < 1 days) return "Launch day";
        if (d < 7 days) return "Launch week";
        if (d < 30 days) return "Launch month";
        if (d < 365 days) return "Year one";
        return "Later";
    }

    function _repdigit(uint256 n) private pure returns (bool) {
        uint256 last = n % 10;
        for (n /= 10; n != 0; n /= 10) if (n % 10 != last) return false;
        return true;
    }

    function _palindrome(uint256 n) private pure returns (bool) {
        uint256 r;
        for (uint256 x = n; x != 0; x /= 10) r = r * 10 + (x % 10);
        return r == n;
    }

    // ── Words ─────────────────────────────────────────────────────────────

    function _description(uint256 id, bytes calldata d, bytes calldata title, uint256 looks) private view returns (bytes memory) {
        string memory h = head(bytes4(d[0:4]));
        return abi.encodePacked(
            title.length == 0 ? bytes("") : abi.encodePacked(unicode"“", title, unicode"” · "),
            id == 0 ? bytes("K1N0 #0, the first K1N0, minted with the collection. ") : abi.encodePacked("K1N0 #", _u(id), " of 8,362 from THE K.LAB. "),
            _headLine(h),
            "K1N0 is an open character with no owner, public domain under CC0: anyone can use it, remix it and make it their own.\\n\\n",
            "Its four colours are its own and never change: no other K1N0 can have them.\\n\\nThe look is alive. Whoever holds it can give each colour an effect, the whole K1N0 a motion and a finish made of its own colours, and turn the 3D view, for the gas only; the image and the 3D piece show the latest look, and every look stays on-chain with who set it",
            looks > 1 ? abi.encodePacked(" (this K1N0 has had ", _u(looks), " looks)") : bytes(""),
            lookTraits ? bytes("") : abi.encodePacked(". Its look now: ", _lookWords(d)),
            ".\\n\\nFully on-chain on Ethereum: the image, the 3D piece and its story. Drag it to turn it; tap the mark in the corner for a random look of its own colours."
        );
    }

    function _headLine(string memory h) private pure returns (bytes memory) {
        bytes32 k = keccak256(bytes(h));
        if (k == keccak256("Monochrome")) return "Monochrome head: one of at most 225 K1N0 whose three blocks share one colour. ";
        if (k == keccak256("Twin fronts")) return "Twin fronts: one of at most 3,150. ";
        if (k == keccak256("Echo centre")) return "Echo centre: one of at most 6,300. ";
        return "";
    }

    function _lookWords(bytes calldata d) private pure returns (bytes memory) {
        return abi.encodePacked(
            _bgFx(uint8(d[4])), " background, ", _headFx(uint8(d[5])), " centre, ", _headFx(uint8(d[6])), " and ", _headFx(uint8(d[7])), " fronts, ",
            _motion(uint8(d[8]) >> 2), ", ", _finish(uint8(d[8]) >> 4), " finish, ", bytes(["slow", "calm", "lively", "fast"][uint8(d[8]) & 3])
        );
    }

    function contractURI(string calldata site) external view returns (string memory) {
        // the collection image: K1N0 #0's colours in the front view, with no title
        bytes memory logo = abi.encodePacked(hex"00030202" hex"0000000001004a64" hex"0001" hex"00");
        bytes memory json = abi.encodePacked(
            '{"name":"THE K.LAB","description":"One symbol, infinite variations.\\n\\nK1N0 is an open character with no owner, public domain under CC0: seven blocks for a head over an X, in clay-like 3D. Anyone can use it, remix it and make it their own. Design yours in THE K.LAB, no wallet needed; a K1N0 Pass turns your design into a K1N0, revealed in the Lab.\\n\\nAs a K1N0 the X and four blocks of the head are always black, and four colours are its own: the background, the centre and the two front blocks. 16 colours in the palette; every combination exists only once, and whoever reveals it also picks its number. 8,362 K1N0. Rarity is built on what never changes: the Head (at most 225 Monochrome), the Number (Genesis, Repdigit, Round, Palindrome, Signature) and when it was Revealed.\\n\\nThe colours never change; the look is alive: holders give each colour an effect and set the 3D view, for the gas only. The image and the 3D piece always show the latest look, and every look is kept on-chain with who set it. When a K1N0 changes hands, its story goes on.\\n\\nFully on-chain on Ethereum: image, interactive 3D piece and metadata, no IPFS, no server.","image":"data:image/svg+xml;base64,',
            _b64(art.render(logo)),
            '","external_link":"', site, '"}'
        );
        return string(abi.encodePacked("data:application/json;base64,", _b64(json)));
    }

    // ── Traits ────────────────────────────────────────────────────────────

    function _name(uint8 i) private pure returns (bytes memory) {
        string[16] memory n = ["Yellow", "Ink", "Pink", "Purple", "Cream", "Grey", "Cyan", "Blue", "Green", "Red", "Orange", "Brown", "Tan", "Magenta", "Navy", "Lime"];
        return bytes(n[i & 15]);
    }

    function _headFx(uint8 i) private pure returns (bytes memory) {
        string[9] memory n = ["None", "Glow", "Pulse", "Blink", "Float", "Shimmer", "Neon", "Metal", "Glitch"];
        return bytes(n[i <= 8 ? i : 0]);
    }

    function _bgFx(uint8 i) private pure returns (bytes memory) {
        string[13] memory n = ["Plain", "Glow", "Pulse", "Scanlines", "Grain", "Pixel rain", "Grid", "Stripes", "Dots", "Gradient", "Checker", "Spotlight", "Scan beam"];
        return bytes(n[i <= 12 ? i : 0]);
    }

    function _motion(uint8 i) private pure returns (bytes memory) {
        return bytes(["Still", "Bounce", "Sway", "Breathe"][i & 3]);
    }

    function _finish(uint8 i) private pure returns (bytes memory) {
        string[16] memory n = ["Clay", "Neon", "Outline", "Deep", "Grain", "Dyed", "Tinted", "Pixel", "Flat", "Toon", "Pop art", "Sketch", "Riso", "Stained glass", "Mosaic", "Engraving"];
        return bytes(n[i & 15]);
    }

    function _t(bytes memory name, bytes memory value) private pure returns (bytes memory) {
        return abi.encodePacked('{"trait_type":"', name, '","value":"', value, '"},');
    }

    function _traits(uint256 id, bytes calldata d, uint256 looks) private view returns (bytes memory t) {
        t = abi.encodePacked(
            "[",
            _t("Background", _name(uint8(d[0]))),
            _t("Centre", _name(uint8(d[1]))),
            _t("Front left", _name(uint8(d[2]))),
            _t("Front right", _name(uint8(d[3]))),
            _t("Head", bytes(head(bytes4(d[0:4]))))
        );
        bytes memory nk = bytes(numberKind(id));
        if (nk.length != 0) t = abi.encodePacked(t, _t("Number", nk));
        t = abi.encodePacked(t, _t("Revealed", bytes(revealed(id))));
        if (lookTraits) {
            t = abi.encodePacked(
                t,
                _t("Background effect", _bgFx(uint8(d[4]))),
                _t("Centre effect", _headFx(uint8(d[5]))),
                _t("Front left effect", _headFx(uint8(d[6]))),
                _t("Front right effect", _headFx(uint8(d[7]))),
                _t("Speed", bytes(["Slow", "Calm", "Lively", "Fast"][uint8(d[8]) & 3]))
            );
            t = abi.encodePacked(t, _t("Motion", _motion(uint8(d[8]) >> 2)), _t("Finish", _finish(uint8(d[8]) >> 4)));
        }
        // distinct colours of the four (the black of the K aside)
        uint256 seen;
        uint256 n;
        for (uint256 i = 0; i < 4; i++) {
            uint256 bit = 1 << (uint8(d[i]) & 15);
            if (seen & bit == 0) { seen |= bit; n++; }
        }
        t = abi.encodePacked(t,
            '{"trait_type":"Colours","value":', _u(n), ',"display_type":"number"},',
            '{"trait_type":"Looks","value":', _u(looks), ',"display_type":"number"}]');
    }

    // ── Helpers ───────────────────────────────────────────────────────────

    function _u(uint256 v) private pure returns (bytes memory s) {
        if (v == 0) return "0";
        uint256 len;
        for (uint256 x = v; x != 0; x /= 10) len++;
        s = new bytes(len);
        while (v != 0) {
            s[--len] = bytes1(uint8(48 + (v % 10)));
            v /= 10;
        }
    }

    function _b64(bytes memory data) private pure returns (bytes memory out) {
        uint256 len = data.length;
        if (len == 0) return "";
        out = new bytes(4 * ((len + 2) / 3));
        bytes memory table = B64;
        assembly ("memory-safe") {
            let tablePtr := add(table, 1)
            let resultPtr := add(out, 32)
            let dataPtr := data
            let endPtr := add(data, len)
            for {} lt(dataPtr, endPtr) {} {
                dataPtr := add(dataPtr, 3)
                let input := mload(dataPtr)
                mstore8(resultPtr, mload(add(tablePtr, and(shr(18, input), 0x3F))))
                resultPtr := add(resultPtr, 1)
                mstore8(resultPtr, mload(add(tablePtr, and(shr(12, input), 0x3F))))
                resultPtr := add(resultPtr, 1)
                mstore8(resultPtr, mload(add(tablePtr, and(shr(6, input), 0x3F))))
                resultPtr := add(resultPtr, 1)
                mstore8(resultPtr, mload(add(tablePtr, and(input, 0x3F))))
                resultPtr := add(resultPtr, 1)
            }
            switch mod(len, 3)
            case 1 { mstore8(sub(resultPtr, 1), 0x3d) mstore8(sub(resultPtr, 2), 0x3d) }
            case 2 { mstore8(sub(resultPtr, 1), 0x3d) }
        }
    }
}
