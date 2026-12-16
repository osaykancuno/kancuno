// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {KLabFaces} from "./KLabFaces.sol";

/// @title THE K.LAB · the K1N0 image
/// @notice Draws a K1N0 as an SVG: the clay K in 3D (faces projected once, see KLabFaces), lit
/// like on kancuno.com, in its four colours on a black K, with the effects of its current look
/// animated in SMIL. Pure: same data, same image. Clay blocks with soft edges (second edition):
/// every face and shadow is stroked 1.6 units wide with round joins over a polygon stored inset by half.
/// Third edition: four more backgrounds (gradient to the centre colour, checker, spotlight, scan beam)
/// and, in the look's speed byte (bits 0-1 speed, 2-3 motion, 4-7 finish), a motion (bounce, sway,
/// breathe) and a finish for the whole K1N0: neon, outline, deep, grain, dyed, tinted, pixel, flat,
/// toon, and art styles: pop art, sketch, riso, stained glass, mosaic, engraving. Finishes only use
/// the K1N0's own colours (and ink and white light); the form of K1N0 never changes.
///
/// data = colours (4: background, centre, front left, front right; the X and the four other blocks
/// of the head are always black) · look (8: effects of background, centre, front left, front right
/// centre, front · speed · yaw · pitch · zoom) · looks count (2) · title length (1) · title
/// @notice Colours and numbers shared by the two halves of the drawing.
abstract contract KLabArtBase {
    bytes internal constant PAL = hex"fbc5000f0d0afc98ca9559bbfff6dc7a74683ff2ff2f6bff27e07aff3b30ff7a1a6b3e26d9b38cff4fd81d2a6bc8f04a";
    bytes16 internal constant HEXD = "0123456789abcdef";

    struct S {
        uint8[7] col; // palette index per group: 0 background, 1 X, 2 (unused), 3 black blocks, 4 centre, 5 front left, 6 front right
        uint8[7] fx; // effect per group (the coloured blocks only; the black K has none)
        uint8 bgFx;
        uint8 motion; // 0 still, 1 bounce, 2 sway, 3 breathe
        uint8 finish; // 0 clay, 1 neon, 2 outline, 3 deep, 4 grain, 5 dyed, 6 tinted, 7 pixel, 8 flat, 9 toon,
        // 10 pop art, 11 sketch, 12 riso, 13 stained glass, 14 mosaic, 15 engraving
        bytes dur; // loop period, e.g. "2.4s"
        uint256 filters; // which shared filters the drawing needs
    }

    function _rgb(uint8 i) internal pure returns (uint256 r, uint256 g, uint256 b) {
        uint256 o = uint256(i) * 3;
        return (uint8(PAL[o]), uint8(PAL[o + 1]), uint8(PAL[o + 2]));
    }

    function _hex(uint256 r, uint256 g, uint256 b) internal pure returns (bytes memory s) {
        s = new bytes(7);
        s[0] = "#";
        uint256[3] memory c = [r > 255 ? 255 : r, g > 255 ? 255 : g, b > 255 ? 255 : b];
        for (uint256 i = 0; i < 3; i++) {
            s[1 + i * 2] = HEXD[c[i] >> 4];
            s[2 + i * 2] = HEXD[c[i] & 15];
        }
    }

    // A palette colour lit like the clay: shade 0-255 plus a little light from the room
    function _lit(uint8 i, uint256 shade) internal pure returns (bytes memory) {
        (uint256 r, uint256 g, uint256 b) = _rgb(i);
        return _hex(_l(r, shade), _l(g, shade), _l(b, shade));
    }

    // palette colour a moved toward palette colour b by pct (0-100), then lit like the clay
    function _litMix(uint8 a, uint8 b, uint256 pct, uint256 shade) internal pure returns (bytes memory) {
        (uint256 r, uint256 g, uint256 bl) = _rgb(a);
        (uint256 r2, uint256 g2, uint256 b2) = _rgb(b);
        r = (r * (100 - pct) + r2 * pct) / 100;
        g = (g * (100 - pct) + g2 * pct) / 100;
        bl = (bl * (100 - pct) + b2 * pct) / 100;
        return _hex(_l(r, shade), _l(g, shade), _l(bl, shade));
    }

    function _l(uint256 v, uint256 s) internal pure returns (uint256) {
        return (v * s + ((255 - v) * s) / 10) / 255;
    }

    // the exact palette colour (the background, the pixel rain)
    function _exact(uint8 i) internal pure returns (bytes memory) {
        (uint256 r, uint256 g, uint256 b) = _rgb(i);
        return _hex(r, g, b);
    }

    function _mix(uint8 i, uint256 white) internal pure returns (bytes memory) {
        (uint256 r, uint256 g, uint256 b) = _rgb(i);
        return _hex(r + ((255 - r) * white) / 100, g + ((255 - g) * white) / 100, b + ((255 - b) * white) / 100);
    }

    function _dark(uint8 i) internal pure returns (bool) {
        (uint256 r, uint256 g, uint256 b) = _rgb(i);
        return (r * 2126 + g * 7152 + b * 722) / 10000 < 110;
    }

    function _u(uint256 v) internal pure returns (bytes memory s) {
        if (v == 0) return "0";
        uint256 n;
        for (uint256 t = v; t != 0; t /= 10) n++;
        s = new bytes(n);
        while (v != 0) {
            s[--n] = bytes1(uint8(48 + (v % 10)));
            v /= 10;
        }
    }

}

/// @notice The background of a K1N0 image and its effect (plain, glow, pulse, scanlines, grain,
/// pixel rain, grid, stripes, dots, gradient, checker, spotlight, scan beam). Split from KLabArt3D
/// so each contract stays small.
contract KLabArtBg is KLabArtBase {
    /// data: the first 9 bytes of the K1N0 data (colours, then the look up to its speed)
    function background(bytes calldata data) external pure returns (bytes memory) {
        S memory s;
        s.col = [uint8(data[0]), 1, 1, 1, uint8(data[1]), uint8(data[2]), uint8(data[3])];
        s.bgFx = uint8(data[4]);
        s.dur = [bytes("4.8s"), "3.2s", "2.4s", "1.6s"][uint8(data[8]) & 3];
        return _background(s);
    }

    function _background(S memory s) private pure returns (bytes memory o) {
        uint8 bg = s.col[0];
        uint8 fx = s.bgFx;
        bytes memory ink = _dark(bg) ? bytes("#ffffff") : bytes("#000000"); // patterns contrast with it
        if (fx == 1) {
            o = abi.encodePacked('<radialGradient id="kb" cx="50%" cy="46%" r="62%"><stop offset="0" stop-color="', _mix(bg, 42), '"/><stop offset="1" stop-color="', _exact(bg), '"/></radialGradient><rect width="100" height="100" fill="url(#kb)"/>');
        } else if (fx == 9) {
            // gradient: the background colour turns toward the centre block's colour, bottom left to top right
            o = abi.encodePacked('<linearGradient id="kb" x1="0" y1="1" x2="1" y2="0"><stop offset=".2" stop-color="', _exact(bg), '"/><stop offset="1" stop-color="', _litMix(bg, s.col[4], 55, 255), '"/></linearGradient><rect width="100" height="100" fill="url(#kb)"/>');
        } else {
            o = abi.encodePacked('<rect width="100" height="100" fill="', _exact(bg), '"/>');
        }
        if (fx == 2) {
            o = abi.encodePacked(o, '<rect width="100" height="100" fill="#ffffff" opacity="0"><animate attributeName="opacity" values="0;0.2;0" dur="', s.dur, '" repeatCount="indefinite"/></rect>');
        } else if (fx == 3) {
            o = abi.encodePacked(o, '<pattern id="kl" patternUnits="userSpaceOnUse" width="2" height="1.6"><rect width="2" height="0.55" fill="', ink, '"/></pattern><rect width="100" height="100" fill="url(#kl)" opacity="0.2"/>');
        } else if (fx == 4) {
            o = abi.encodePacked(o, '<filter id="kn" x="0" y="0" width="100" height="100" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100" height="100" filter="url(#kn)" opacity="0.32" style="mix-blend-mode:overlay"/>');
        } else if (fx == 5) {
            o = abi.encodePacked(o, _rain(s, ink));
        } else if (fx == 10) {
            o = abi.encodePacked(o, '<pattern id="kp" patternUnits="userSpaceOnUse" width="12" height="12"><path d="M0 0H6V6H0ZM6 6H12V12H6Z" fill="', ink, '"/></pattern><rect width="100" height="100" fill="url(#kp)" opacity="0.12"/>');
        } else if (fx == 11) {
            // spotlight: the room is dark around the light on K1N0
            o = abi.encodePacked(o, '<radialGradient id="kv" cx="50" cy="44" r="66" gradientUnits="userSpaceOnUse"><stop offset="0.21" stop-opacity="0"/><stop offset="1" stop-opacity="0.62"/></radialGradient><rect width="100" height="100" fill="url(#kv)"/>');
        } else if (fx == 12) {
            // scan beam: a band of light that sweeps down the room
            o = abi.encodePacked(o, '<linearGradient id="kv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="0.4"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><rect width="100" height="12" y="-12" fill="url(#kv)"><animate attributeName="y" values="-12;100" dur="', s.dur, '" repeatCount="indefinite"/></rect>');
        } else if (fx >= 6 && fx <= 8) {
            bytes memory tile = fx == 6
                ? abi.encodePacked('<path d="M0 0H6M0 0V6" stroke="', ink, '" stroke-width="0.35"/>')
                : fx == 7
                    ? abi.encodePacked('<rect width="2.2" height="6" fill="', ink, '"/>')
                    : abi.encodePacked('<circle cx="3" cy="3" r="0.9" fill="', ink, '"/>');
            o = abi.encodePacked(o, '<pattern id="kp" patternUnits="userSpaceOnUse" width="6" height="6"', fx == 7 ? bytes(' patternTransform="rotate(45)"') : bytes(""), ">", tile, '</pattern><rect width="100" height="100" fill="url(#kp)" opacity="', fx == 6 ? bytes("0.22") : bytes("0.14"), '"/>');
        }
    }

    // Pixel rain behind the K, in the colours of the head
    function _rain(S memory s, bytes memory ink) private pure returns (bytes memory g) {
        uint8[3] memory tones = [s.col[4], s.col[5], s.col[6]];
        for (uint256 i = 0; i < 18; i++) {
            uint256 h = uint256(keccak256(abi.encodePacked(i, s.col[0], s.col[2], s.col[4], s.col[5])));
            uint256 x = (h % 24) * 4 + 2;
            uint256 y0 = (h >> 8) % 110;
            bytes memory yy = _u(y0);
            g = abi.encodePacked(g, '<rect x="', _u(x), '" y="', yy, '" width="2.4" height="2.4" fill="', i % 4 == 3 ? ink : _exact(tones[i % 3]), '" opacity="0.55"><animate attributeName="y" values="-6;104" dur="', s.dur,
                '" begin="-', _u((h >> 16) % 48), '00ms" repeatCount="indefinite"/></rect>');
        }
    }

}

contract KLabArt3D is KLabArtBase {
    KLabArtBg public immutable bg;

    constructor(KLabArtBg bg_) {
        bg = bg_;
    }

    function render(bytes calldata data) external view returns (bytes memory) {
        S memory s;
        s.col = [uint8(data[0]), 1, 1, 1, uint8(data[1]), uint8(data[2]), uint8(data[3])];
        s.fx = [0, 0, 0, 0, uint8(data[5]), uint8(data[6]), uint8(data[7])];
        s.bgFx = uint8(data[4]);
        s.motion = (uint8(data[8]) >> 2) & 3;
        s.finish = uint8(data[8]) >> 4;
        s.dur = [bytes("4.8s"), "3.2s", "2.4s", "1.6s"][uint8(data[8]) & 3];
        // dyed: the X takes the centre colour; tinted: the X leans to front left, the black blocks to front right
        if (s.finish == 5) s.col[1] = s.col[4];
        uint256 tlen = uint8(data[14]);

        bytes memory fig;
        for (uint256 g = 1; g <= 6; g++) if (g != 2) fig = abi.encodePacked(fig, _group(s, g));
        if (s.finish == 2) fig = abi.encodePacked(fig, _outline());
        if (s.finish == 4) fig = abi.encodePacked('<g filter="url(#kr)">', fig, "</g>");
        if (s.finish >= 10 && s.finish != 13) fig = abi.encodePacked('<g filter="url(#ka)">', fig, "</g>");
        bytes memory body = _move(s, _shadow(s), fig);
        body = abi.encodePacked(bg.background(data[:9]), body);
        // pixel: the whole picture in big square pixels (2 units, 50 across), as the 3D piece at low resolution
        if (s.finish == 7) body = abi.encodePacked('<g filter="url(#kz)">', body, "</g>");
        return abi.encodePacked(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="1024" height="1024"><title>',
            tlen == 0 ? bytes("K1N0") : bytes(data[15:15 + tlen]), unicode" · THE K.LAB</title><defs>",
            _filters(s), "</defs>", body, "</svg>"
        );
    }

    // the motion of the whole K1N0, as in the 3D piece: bounce lifts it off its shadow, sway and
    // breathe turn and swell it (shadow included) around the middle of the figure
    function _move(S memory s, bytes memory shadow, bytes memory fig) private pure returns (bytes memory) {
        bytes memory t = abi.encodePacked(' dur="', s.dur, '" repeatCount="indefinite"');
        bytes memory ease = ' calcMode="spline" keyTimes="0;0.5;1" keySplines="0.45 0 0.55 1;0.45 0 0.55 1"';
        if (s.motion == 1) {
            return abi.encodePacked(shadow, '<g><animateTransform attributeName="transform" type="translate" values="0 0;-1.4 -2.8;0 0"', ease, t, "/>", fig, "</g>");
        }
        if (s.motion == 2) {
            return abi.encodePacked('<g><animateTransform attributeName="transform" type="rotate" values="0 50 41;5 50 41;0 50 41;-5 50 41;0 50 41"', t, "/>", shadow, fig, "</g>");
        }
        if (s.motion == 3) {
            return abi.encodePacked('<g transform="translate(50 41)"><g><animateTransform attributeName="transform" type="scale" values="1;1.06;1"', ease, t, '/><g transform="translate(-50 -41)">', shadow, fig, "</g></g></g>");
        }
        return abi.encodePacked(shadow, fig);
    }

    // outline: a thin light line along every face of the figure
    function _outline() private pure returns (bytes memory g) {
        g = '<g fill="none" stroke="#ffffff" stroke-width="0.45" stroke-linejoin="round" opacity="0.85">';
        bytes memory F = KLabFaces.FACES;
        for (uint256 p = 0; p < F.length; ) {
            uint256 len = uint8(F[p + 2]);
            if (uint8(F[p]) != 0) g = abi.encodePacked(g, '<path d="', _slice(F, p + 3, len), '"/>');
            p += 3 + len;
        }
        g = abi.encodePacked(g, "</g>");
    }

    // ── Colours ───────────────────────────────────────────────────────────

    // ── Background ────────────────────────────────────────────────────────

    // ── The K ─────────────────────────────────────────────────────────────

    function _shadow(S memory s) private pure returns (bytes memory g) {
        (uint256 r, uint256 gg, uint256 b) = _rgb(s.col[0]);
        g = abi.encodePacked('<g fill="', _hex((r * 35) / 100, (gg * 35) / 100, (b * 35) / 100), '" stroke="', _hex((r * 35) / 100, (gg * 35) / 100, (b * 35) / 100), '" stroke-width="1.6" stroke-linejoin="round" opacity="', s.finish == 3 ? bytes("0.8") : bytes("0.5"), '">');
        bytes memory F = KLabFaces.FACES;
        for (uint256 p = 0; p < F.length; ) {
            uint256 len = uint8(F[p + 2]);
            if (uint8(F[p]) == 0) g = abi.encodePacked(g, '<path d="', _slice(F, p + 3, len), '"/>');
            p += 3 + len;
        }
        g = abi.encodePacked(g, "</g>");
    }

    function _group(S memory s, uint256 grp) private pure returns (bytes memory g) {
        uint8 c = s.col[grp];
        uint8 fx = s.fx[grp];
        bytes memory F = KLabFaces.FACES;
        for (uint256 p = 0; p < F.length; ) {
            uint256 len = uint8(F[p + 2]);
            if (uint8(F[p]) == grp) g = abi.encodePacked(g, _face(s, grp, c, fx, uint8(F[p + 1]), _slice(F, p + 3, len)));
            p += 3 + len;
        }
        // neon finish: the whole K1N0 glows, the X and the black blocks too
        bytes memory a = _groupAttrs(s, fx);
        if (a.length == 0 && s.finish == 1) { s.filters |= 1; a = ' filter="url(#kg)"'; }
        return abi.encodePacked("<g", a, ">", _groupAnim(s, fx, grp), g, "</g>");
    }

    function _face(S memory s, uint256 grp, uint8 c, uint8 fx, uint256 shade, bytes memory d) private pure returns (bytes memory) {
        // every effect keeps the K1N0's own colours: effects add light and motion; finishes may only
        // carry one of its four colours onto the X and the black blocks
        if (s.finish == 3) shade = (shade * shade) / 220 > 255 ? 255 : (shade * shade) / 220; // deep: stronger light and shade
        if (s.finish == 8 || s.finish == 9 || s.finish == 10) shade = shade >= 190 ? 250 : 200; // flat / toon / pop art: two tones, like a vector drawing
        if (s.finish == 13) shade = (shade * 5) / 4 > 255 ? 255 : (shade * 5) / 4; // stained glass: lit from behind
        bytes memory col = s.finish == 6 && (grp == 1 || grp == 3) ? _litMix(c, s.col[grp == 1 ? 5 : 6], 60, shade) : _lit(c, shade);
        if (s.finish == 1) {
            // neon finish: every edge lit, the X in the front left colour, the black blocks in the centre's
            uint8 e = grp == 1 ? s.col[5] : grp == 3 ? s.col[4] : c;
            return abi.encodePacked('<path d="', d, '" fill="', col, '" stroke="', _mix(e, 25), '" stroke-width="1.6" stroke-linejoin="round"/>');
        }
        if (s.finish == 9 || s.finish == 10 || s.finish == 11 || s.finish == 13) {
            // toon, pop art, sketch: a dark ink line around every face; stained glass: wider, the lead
            return abi.encodePacked('<path d="', d, '" fill="', col, '" stroke="#0f0d0a" stroke-width="', s.finish == 13 ? bytes("2.6") : bytes("1.6"), '" stroke-linejoin="round"/>');
        }
        if (fx == 6) {
            // neon: the light runs along the edges (and glows, filter kg)
            return abi.encodePacked('<path d="', d, '" fill="', col, '" stroke="', _mix(c, 35), '" stroke-width="1.6" stroke-linejoin="round"/>');
        }
        if (fx == 7) {
            // metal: a bright edge (and a glint that crosses it, filter km)
            return abi.encodePacked('<path d="', d, '" fill="', col, '" stroke="', _mix(c, 45), '" stroke-width="1.6" stroke-linejoin="round"/>');
        }
        return abi.encodePacked('<path d="', d, '" fill="', col, '" stroke="', col, '" stroke-width="1.6" stroke-linejoin="round"/>');
    }

    function _groupAttrs(S memory s, uint8 fx) private pure returns (bytes memory) {
        if (fx == 1 || fx == 6) { s.filters |= 1; return ' filter="url(#kg)"'; }
        if (fx == 2) { s.filters |= 2; return ' filter="url(#kq)"'; }
        if (fx == 5) { s.filters |= 4; return ' filter="url(#ks)"'; }
        if (fx == 8) { s.filters |= 8; return ' filter="url(#kx)"'; }
        if (fx == 7) { s.filters |= 16; return ' filter="url(#km)"'; }
        return "";
    }

    function _groupAnim(S memory s, uint8 fx, uint256 grp) private pure returns (bytes memory) {
        bytes memory t = abi.encodePacked(' dur="', s.dur, '" repeatCount="indefinite"');
        if (fx == 3) {
            return abi.encodePacked('<animate attributeName="opacity" values="1;1;0.12;1;1" keyTimes="0;0.44;0.5;0.56;1"', t, "/>");
        }
        if (fx == 4) {
            // float: the blocks of this colour rise and settle, each colour a little after the other
            return abi.encodePacked('<animateTransform attributeName="transform" type="translate" values="0 0;0 -2.6;0 0" keyTimes="0;0.5;1" calcMode="spline" keySplines="0.45 0 0.55 1;0.45 0 0.55 1" begin="-', _u(grp * 3), '00ms"', t, "/>");
        }
        return "";
    }

    function _filters(S memory s) private pure returns (bytes memory f) {
        // the filters are only known after the groups are drawn: draw them first to set the flags
        for (uint256 g = 4; g <= 6; g++) _groupAttrs(s, s.fx[g]);
        if (s.finish == 1 || s.finish == 13) s.filters |= 1;
        if (s.finish >= 10) f = abi.encodePacked(f, _art(s));
        if (s.finish == 7) {
            f = abi.encodePacked(f, '<filter id="kz" x="0" y="0" width="100" height="100" filterUnits="userSpaceOnUse"><feFlood flood-opacity="0" result="z"/><feFlood x="0.5" y="0.5" width="1" height="1"/><feComposite in2="z" width="2" height="2"/><feTile result="a"/><feComposite in="SourceGraphic" in2="a" operator="in"/><feMorphology operator="dilate" radius="1"/></filter>');
        }
        if (s.finish == 4) {
            // grain: a fine clay texture over the figure only
            f = abi.encodePacked(f, '<filter id="kr" x="0" y="0" width="100" height="100" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="3"/><feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.1 0.75" result="n"/><feComposite in="n" in2="SourceAlpha" operator="in" result="m"/><feComposite in="m" in2="SourceGraphic" operator="over"/></filter>');
        }
        bytes memory t = abi.encodePacked(' dur="', s.dur, '" repeatCount="indefinite"');
        if (s.filters & 1 != 0) {
            f = abi.encodePacked(f, '<filter id="kg" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>');
        }
        if (s.filters & 2 != 0) {
            f = abi.encodePacked(f, '<filter id="kq" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="0.3" result="b"><animate attributeName="stdDeviation" values="0.3;2.6;0.3"', t, '/></feGaussianBlur><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>');
        }
        if (s.filters & 4 != 0) {
            bytes memory fn = abi.encodePacked('type="linear" slope="1"><animate attributeName="slope" values="1;1;1.75;1;1" keyTimes="0;0.35;0.5;0.65;1"', t, "/>");
            f = abi.encodePacked(f, '<filter id="ks"><feComponentTransfer><feFuncR ', fn, '</feFuncR><feFuncG ', fn, '</feFuncG><feFuncB ', fn, "</feFuncB></feComponentTransfer></filter>");
        }
        if (s.filters & 8 != 0) {
            f = abi.encodePacked(f, '<filter id="kx" x="-20%" y="-20%" width="140%" height="140%"><feOffset in="SourceGraphic" dx="0" result="o"><animate attributeName="dx" values="0;1.4;-1;0;0;0.8;0" calcMode="discrete"', t,
                '/></feOffset><feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.9 0" result="r"/><feOffset in="r" dx="-0.8" result="ro"/><feBlend in="o" in2="ro" mode="screen"/></filter>');
        }
        if (s.filters & 16 != 0) {
            // a white glint sweeping across: light added on top, the colour underneath unchanged
            f = abi.encodePacked(f, '<filter id="km" x="0" y="0" width="100" height="100" filterUnits="userSpaceOnUse"><feSpecularLighting in="SourceAlpha" surfaceScale="1" specularConstant="1.1" specularExponent="22" lighting-color="#ffffff" result="l"><fePointLight y="18" z="14" x="10"><animate attributeName="x" values="10;90;10"', t,
                '/></fePointLight></feSpecularLighting><feComposite in="l" in2="SourceAlpha" operator="in" result="m"/><feComposite in="SourceGraphic" in2="m" operator="arithmetic" k2="1" k3="0.55"/></filter>');
        }
    }

    // The art styles: a texture tiled across the figure (and only the figure), or the riso ghost.
    // Tiles in picture units (100 across), the same sizes as the 3D piece draws them.
    function _art(S memory s) private pure returns (bytes memory f) {
        f = '<filter id="ka" x="0" y="0" width="100" height="100" filterUnits="userSpaceOnUse"><feFlood flood-opacity="0" result="z"/>';
        if (s.finish == 12) {
            // riso: the figure printed a second time in the front left colour, a little off register
            return abi.encodePacked(f, '<feFlood flood-color="', _exact(s.col[5]), '" flood-opacity="0.8"/><feComposite in2="SourceAlpha" operator="in"/><feOffset dx="1.2" dy="0.8"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>');
        }
        if (s.finish == 10) {
            // pop art: round halftone dots, 3 units apart
            f = abi.encodePacked(f, _tile("#0f0d0a", "0.7", "0.7", "1.6", "1.6", "3", "t"), '<feGaussianBlur in="t" stdDeviation="0.4"/><feComponentTransfer><feFuncA type="discrete" tableValues="0 0 0.35 0.35"/></feComponentTransfer>');
        } else if (s.finish == 11) {
            // sketch: pencil cross-hatching
            f = abi.encodePacked(f, _tile("#0f0d0a", "0", "0", "0.36", "1.8", "1.8", "a"), _tile("#0f0d0a", "0", "0", "1.8", "0.36", "1.8", "b"), '<feMerge><feMergeNode in="a"/><feMergeNode in="b"/></feMerge><feComponentTransfer><feFuncA type="linear" slope="0.22"/></feComponentTransfer>');
        } else if (s.finish == 14) {
            // mosaic: tesserae with light grout
            f = abi.encodePacked(f, _tile("#fff6dc", "0", "0", "0.35", "2.5", "2.5", "a"), _tile("#fff6dc", "0", "0", "2.5", "0.35", "2.5", "b"), '<feMerge><feMergeNode in="a"/><feMergeNode in="b"/></feMerge><feComponentTransfer><feFuncA type="linear" slope="0.85"/></feComponentTransfer>');
        } else {
            // engraving: fine parallel lines
            f = abi.encodePacked(f, _tile("#0f0d0a", "0", "0", "1.2", "0.45", "1.2", "t"), '<feComponentTransfer><feFuncA type="linear" slope="0.4"/></feComponentTransfer>');
        }
        f = abi.encodePacked(f, '<feComposite in2="SourceAlpha" operator="in"/><feComposite in2="SourceGraphic" operator="over"/></filter>');
    }

    function _tile(bytes memory c, bytes memory x, bytes memory y, bytes memory w, bytes memory h, bytes memory p, bytes memory r) private pure returns (bytes memory) {
        return abi.encodePacked('<feFlood flood-color="', c, '" x="', x, '" y="', y, '" width="', w, '" height="', h,
            abi.encodePacked('"/><feComposite in2="z" width="', p, '" height="', p, '"/><feTile result="', r, '"/>'));
    }

    // ── Helpers ───────────────────────────────────────────────────────────

    function _slice(bytes memory b, uint256 start, uint256 len) private pure returns (bytes memory out) {
        out = new bytes(len);
        for (uint256 i = 0; i < len; i++) out[i] = b[start + i];
    }

}
