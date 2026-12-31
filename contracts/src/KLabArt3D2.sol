// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {KLabFaces} from "./KLabFaces.sol";
import {KLabArtBase, KLabArtBg} from "./KLabArt3D.sol";
import {KLabPaintArt} from "./KLabPaintArt.sol";

/// @title THE K.LAB · the K1N0 image, fourth edition (update 6: K PAINT)
/// @notice KLabArt3D, with the K1N0's K PAINT when it has one: data may go on after the title with the
/// paint's image (KLabPaint.imageOf: a PNG's IDAT chunk), drawn on the faces of the black base by
/// KLabPaintArt in the K1N0's own colours, inside the figure (it moves, glows and is shaded with it).
/// Without paint the image is byte for byte the one of KLabArt3D, but for the Mosaic finish, drawn again so
/// that every block keeps its shape. Same backgrounds (KLabArtBg).
contract KLabArt3D2 is KLabArtBase {
    KLabArtBg public immutable bg;
    KLabPaintArt public immutable paintArt;

    constructor(KLabArtBg bg_, KLabPaintArt paintArt_) {
        bg = bg_;
        paintArt = paintArt_;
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

        // K PAINT, after the title: the paint's image; none: the clay
        bytes calldata paint = data[15 + tlen:];
        bool painted = paint.length != 0;

        bytes memory fig;
        for (uint256 g = 1; g <= 6; g++) if (g != 2) fig = abi.encodePacked(fig, _group(s, g, painted));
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
            _filters(s), painted ? paintArt.defs(paint, bytes4(data[0:4])) : bytes(""), "</defs>", body, "</svg>"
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

    function _group(S memory s, uint256 grp, bool painted) private view returns (bytes memory g) {
        uint8 c = s.col[grp];
        uint8 fx = s.fx[grp];
        bytes memory F = KLabFaces.FACES;
        uint256 k = 0; // the face's index in KLabFaces
        for (uint256 p = 0; p < F.length; ) {
            uint256 len = uint8(F[p + 2]);
            if (uint8(F[p]) == grp) {
                g = abi.encodePacked(g, _face(s, grp, c, fx, uint8(F[p + 1]), _slice(F, p + 3, len)));
                // the paint of a face of the black base goes right on it (the head still covers the X)
                if (painted && (grp == 1 || grp == 3)) g = abi.encodePacked(g, paintArt.frag(k));
            }
            p += 3 + len;
            k++;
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
        if (s.finish == 14) {
            // mosaic: the grout runs around every face too, in its own colour
            return abi.encodePacked('<path d="', d, '" fill="', col, '" stroke="', c == 1 ? _mix(1, 22) : _lit(c, (shade * 5) / 9), '" stroke-width="1" stroke-linejoin="round"/>');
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
            // mosaic: tesserae, with grout in the colour under it, darker (lighter on ink), so every block keeps its shape
            bytes memory t = 'type="table" tableValues="0 0.06 0.16 0.29 0.44 0.62"/>';
            return abi.encodePacked(f, _tile("#0f0d0a", "0", "0", "0.35", "2.5", "2.5", "a"), _tile("#0f0d0a", "0", "0", "2.5", "0.35", "2.5", "b"),
                abi.encodePacked('<feMerge result="m"><feMergeNode in="a"/><feMergeNode in="b"/></feMerge><feComponentTransfer in="SourceGraphic" color-interpolation-filters="sRGB"><feFuncR ', t, "<feFuncG ", t, "<feFuncB ", t),
                '</feComponentTransfer><feComposite in2="m" operator="in" result="g"/><feColorMatrix in="SourceGraphic" color-interpolation-filters="sRGB" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 -0.47 -1.57 -0.16 0.5 0"/><feComposite in2="m" operator="in" result="h"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="g"/><feMergeNode in="h"/></feMerge></filter>');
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
