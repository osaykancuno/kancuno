// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IKLabForPaint {
    function ownerOf(uint256 id) external view returns (address);
    function isLookOperator(address holder, address operator) external view returns (bool);
    function owner() external view returns (address);
    function refreshMetadata(uint256 from, uint256 to) external;
}

/// @title THE K.LAB · K PAINT
/// @author K4NCUN0 (kancuno.com)
/// @notice Paint on a K1N0, stored on-chain. Only the black base is painted (the X and the four black
/// blocks of the head); the three coloured blocks never change, and neither does the background chosen at
/// the reveal. A K1N0 starts black, and its holder may bring it to light with the three colours of its own
/// blocks. A paint uses slots, not colours: 0 ink, 1 centre, 2 front left, 3 front right, so every K1N0 shows
/// it in its own block colours.
///
/// - A holder (or a look operator they chose: an app they trust with their K1N0's looks, and so with
///   its paint too) paints their K1N0 at HOLDER_DENSITY px per world unit, or
///   applies an artist's skin, or clears it back to the clay, for the gas only. The paint stays with
///   the K1N0 when it changes hands, like its look.
/// - Every paint comes with its image: what the K1N0's image shows, the IDAT chunk of a small PNG made by
///   the painting tool, compressing the rows KLabPaintArt.imageFor gives for the paint at HOLDER_DENSITY. It
///   is kept, so the metadata never redraws it (light for every marketplace); for a holder's paint anyone
///   can inflate it and check it against imageFor(the paint).
/// - Artists approved by THE K.LAB's owner publish skins, at up to 300 px per world unit, in as many
///   parts as they need, then finish them with their image (the skin at HOLDER_DENSITY, made by the
///   artist's tool; the 3D piece shows the skin in full): a finished skin never changes and anyone can apply it.
/// - Artists earn from their skins. An open skin is worn for the gas only, and whoever puts it on may add a
///   tip: all of it goes to the artist. An edition skin is worn by at most `editions` K1N0, each paying its
///   price once (the number and the price are set when the skin is finished; the artist may lower the
///   price, never raise it). The right to wear it belongs to the K1N0, not the wallet: that K1N0 wears it
///   again at any time for the gas only, also after its next holder buys it. On an edition, THE K.LAB keeps
///   the fee set when the skin was finished (never above MAX_FEE_BPS, 10%; a later change of `fee` only
///   reaches skins finished after it); tips are never cut. Earnings wait here until withdrawn, also by an
///   artist no longer approved.
///
/// Format: the 30 faces of the base in a fixed order (faceSize), rows top to bottom, in runs of one
/// slot: a byte slot << 5 | n, where n 0-30 is a run of n+1 px and n = 31 is followed by v, 1 to 3 bytes of
/// 7 bits each (lowest first, the top bit set when another follows), for a run of 32 + v px (a whole face
/// of one slot is one run, even at 300 px). The data is kept as the code of small contracts (no storage slots per byte).
/// Slots 0-3 are today's; 4-6 are kept for the colours a K1N0 gains by a merge, the only way to paint with more
/// colours: a renderer draws them only for a K1N0 that gained them (and for an approved artist's skin made with
/// a merged K1N0, worn as the artist's work), else as ink, as today's renderers always do; 7 is not used. Merges
/// go on until a K1N0 holds the whole palette (its 16 colours, ink included), so past six gained colours the paint
/// needs more slots: data whose first byte is 0xFF (slot 7, a long run) is reserved
/// for that later format (more slots, for K1N0 merged into more colours): this contract stores it like any other,
/// and only a renderer that knows that format can draw it. The Lab never writes a first byte of 0xFF in this format.
/// Renderers read it with paintOf; nothing here draws.
contract KLabPaint {
    IKLabForPaint public immutable klab;

    uint16 public constant HOLDER_DENSITY = 70;
    uint16 public constant MAX_DENSITY = 300;
    uint256 public constant CHUNK = 24_000; // bytes per data contract (under the 24,576 code limit)
    /// The most a paint may weigh, so a K1N0's metadata stays light enough for every marketplace to read
    /// (EIP-7825 caps a call at 16,777,216 gas; the metadata of the heaviest paint takes under 15M): a
    /// holder's paint, an artist's skin, an image, and a paint or skin with its image. A rich paint at
    /// 70 px is 5-14 KB, its image 2-9 KB; a line-art skin at 300 px about 16 KB.
    uint256 public constant MAX_HOLDER_BYTES = 16_000;
    uint256 public constant MAX_SKIN_BYTES = 24_000;
    /// @notice At most this many parts per skin: every read of a skin costs a cold call per part, so many tiny
    /// parts could push tokenURI past the call gas cap for every K1N0 wearing it (security review, 2026-12-21)
    uint256 public constant MAX_SKIN_PARTS = 4;
    uint256 public constant MAX_IMAGE_BYTES = 20_000;
    uint256 public constant MAX_TOTAL_BYTES = 32_000;
    uint256 public constant FACES = 30;
    /// THE K.LAB's share of an edition's price, in basis points: never above 10%
    uint256 public constant MAX_FEE_BPS = 1_000;

    struct Skin {
        address artist;
        uint16 density;
        bool finished;
        string name;
        address[] chunks;
        address image;
        uint96 price; // an edition's price in wei (set when finished; may only go down)
        uint32 editions; // 0: an open skin; else how many K1N0 may wear it
        uint32 sold;
        uint16 fee; // THE K.LAB's share of each edition, fixed when finished (basis points)
    }

    struct TokenPaint {
        uint32 skin; // 0: the holder's own paint (chunks), else the skin applied
        uint16 density;
        uint40 time;
        address by;
        address[] chunks;
        address image; // a holder's paint; a skin's is the skin's
    }

    mapping(address => bool) public isArtist;
    Skin[] private _skins; // skin id = index + 1
    mapping(uint256 => TokenPaint) private _paint;
    /// the edition number K1N0 #id holds of a skin (0: none): its right to wear it, for the gas only
    mapping(uint256 => mapping(uint32 => uint32)) public editionOf;
    /// ETH waiting for each artist (tips and editions), and for THE K.LAB
    mapping(address => uint256) public earnings;
    uint256 public houseEarnings;
    uint16 public fee = 1_000;

    event ArtistSet(address indexed artist, bool approved);
    event SkinStarted(uint32 indexed skin, address indexed artist, string name, uint16 density);
    event SkinFinished(uint32 indexed skin, uint256 bytes_);
    event Painted(uint256 indexed id, address indexed by, uint32 indexed skin, uint16 density, uint256 bytes_);
    event Cleared(uint256 indexed id, address indexed by);
    event EditionBought(uint256 indexed id, uint32 indexed skin, uint32 number, uint256 price);
    event Tipped(uint256 indexed id, uint32 indexed skin, address indexed artist, uint256 amount);
    event PriceLowered(uint32 indexed skin, uint256 price);
    event FeeSet(uint256 bps);
    event Withdrawn(address indexed to, uint256 amount);

    error NotOwner();
    error NotHolder();
    error NotArtist();
    error BadDensity();
    error NoData();
    error TooBig();
    error NoSkin();
    error SkinFinishedAlready();
    error SkinNotFinished();
    error BadName();
    error BadImage();
    error SoldOut();
    error WrongPrice();
    error BadEdition();
    error BadFee();
    error NothingToWithdraw();
    error SendFailed();

    constructor(IKLabForPaint klab_) {
        klab = klab_;
    }

    // ── Holders ───────────────────────────────────────────────────────────

    /// @notice Paint K1N0 #id with `data` (HOLDER_DENSITY, see the format above) and its image
    /// (KLabPaintArt.imageFor(data)). Replaces any paint.
    function paint(uint256 id, bytes calldata data, bytes calldata image) external {
        _onlyHolder(id);
        if (data.length == 0) revert NoData();
        if (data.length > MAX_HOLDER_BYTES || data.length + image.length > MAX_TOTAL_BYTES) revert TooBig();
        _checkImage(image);
        TokenPaint storage p = _paint[id];
        p.skin = 0;
        p.density = HOLDER_DENSITY;
        p.time = uint40(block.timestamp);
        p.by = msg.sender;
        delete p.chunks;
        p.image = _write(image);
        for (uint256 at = 0; at < data.length; at += CHUNK) {
            uint256 end = at + CHUNK < data.length ? at + CHUNK : data.length;
            p.chunks.push(_write(data[at:end]));
        }
        emit Painted(id, msg.sender, 0, HOLDER_DENSITY, data.length);
        _refresh(id);
    }

    /// @notice Dress K1N0 #id in a finished skin, with `tip` wei to its artist (0: none). Replaces any paint.
    /// An open skin, or an edition this K1N0 already holds, costs the gas only: send exactly the tip. An
    /// edition not held yet: send exactly its price plus the tip (a price changed meanwhile reverts, so
    /// nobody pays what they did not see), and this K1N0 gets the next edition number for good.
    function applySkin(uint256 id, uint32 skin, uint256 tip) external payable {
        _onlyHolder(id);
        Skin storage s = _skin(skin);
        if (!s.finished) revert SkinNotFinished();
        uint256 price = 0;
        if (s.editions != 0 && editionOf[id][skin] == 0) {
            if (s.sold >= s.editions) revert SoldOut();
            price = s.price;
            uint32 number = ++s.sold;
            editionOf[id][skin] = number;
            uint256 cut = (price * s.fee) / 10_000;
            houseEarnings += cut;
            earnings[s.artist] += price - cut;
            emit EditionBought(id, skin, number, price);
        }
        if (msg.value != price + tip) revert WrongPrice();
        if (tip != 0) {
            earnings[s.artist] += tip;
            emit Tipped(id, skin, s.artist, tip);
        }
        TokenPaint storage p = _paint[id];
        p.skin = skin;
        p.density = s.density;
        p.time = uint40(block.timestamp);
        p.by = msg.sender;
        delete p.chunks;
        p.image = address(0);
        emit Painted(id, msg.sender, skin, s.density, 0);
        _refresh(id);
    }

    /// @notice Back to the clay: K1N0 #id has no paint.
    function clear(uint256 id) external {
        _onlyHolder(id);
        delete _paint[id];
        emit Cleared(id, msg.sender);
        _refresh(id);
    }

    // ── Artists ───────────────────────────────────────────────────────────

    /// @notice THE K.LAB's owner approves (or removes) an artist. Their finished skins stay.
    function setArtist(address artist, bool approved) external {
        if (msg.sender != klab.owner()) revert NotOwner();
        isArtist[artist] = approved;
        emit ArtistSet(artist, approved);
    }

    /// @notice Start a skin; add its data with addToSkin, then finishSkin. Returns its id.
    function startSkin(string calldata name, uint16 density) external returns (uint32 skin) {
        if (!isArtist[msg.sender]) revert NotArtist();
        if (density < HOLDER_DENSITY || density > MAX_DENSITY) revert BadDensity();
        if (bytes(name).length == 0 || bytes(name).length > 48) revert BadName();
        for (uint256 i = 0; i < bytes(name).length; i++) {
            bytes1 c = bytes(name)[i];
            // as K1N0 titles: letters, digits, space and - _ . ' ! # (plain text in JSON, markdown and HTML)
            bool ok = (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c == " " || c == "-" ||
                c == "_" || c == "." || c == "'" || c == "!" || c == "#";
            if (!ok) revert BadName();
        }
        _skins.push();
        Skin storage s = _skins[_skins.length - 1];
        s.artist = msg.sender;
        s.density = density;
        s.name = name;
        skin = uint32(_skins.length);
        emit SkinStarted(skin, msg.sender, name, density);
    }

    /// @notice Add up to CHUNK bytes to an unfinished skin of yours (in order)
    function addToSkin(uint32 skin, bytes calldata data) external {
        Skin storage s = _skin(skin);
        if (s.artist != msg.sender || !isArtist[msg.sender]) revert NotArtist();
        if (s.finished) revert SkinFinishedAlready();
        if (data.length == 0) revert NoData();
        if (data.length > CHUNK) revert TooBig();
        if (s.chunks.length >= MAX_SKIN_PARTS) revert TooBig();
        if (_length(s.chunks) + data.length > MAX_SKIN_BYTES) revert TooBig();
        s.chunks.push(_write(data));
    }

    /// @notice Finish a skin of yours with its image (the skin at HOLDER_DENSITY through
    /// KLabPaintArt.imageFor's rule): from now on it never changes and anyone can apply it.
    /// editions 0: an open skin (price 0), worn for the gas only; else at most `editions` K1N0 wear it,
    /// each paying `price` once (0 too: a limited skin at no price).
    function finishSkin(uint32 skin, bytes calldata image, uint96 price, uint32 editions) external {
        if (editions == 0 && price != 0) revert BadEdition();
        Skin storage s = _skin(skin);
        if (s.artist != msg.sender || !isArtist[msg.sender]) revert NotArtist(); // a removed artist finishes nothing
        if (s.finished) revert SkinFinishedAlready();
        if (s.chunks.length == 0) revert NoData();
        _checkImage(image);
        if (_length(s.chunks) + image.length > MAX_TOTAL_BYTES) revert TooBig();
        s.image = _write(image);
        s.price = price;
        s.editions = editions;
        s.fee = fee;
        s.finished = true;
        emit SkinFinished(skin, _length(s.chunks));
    }

    /// @notice Lower the price of an edition skin of yours (never raise it)
    function lowerPrice(uint32 skin, uint96 price) external {
        Skin storage s = _skin(skin);
        if (s.artist != msg.sender) revert NotArtist();
        if (s.editions == 0 || price >= s.price) revert WrongPrice();
        s.price = price;
        emit PriceLowered(skin, price);
    }

    // ── Earnings ──────────────────────────────────────────────────────────

    /// @notice Your tips and editions, sent to `to` (yourself, or any address of yours)
    function withdraw(address to) external {
        if (to == address(0)) revert SendFailed();
        uint256 amount = earnings[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        earnings[msg.sender] = 0;
        _send(to, amount);
    }

    /// @notice THE K.LAB's share of the editions, sent to THE K.LAB's owner
    function withdrawHouse() external {
        address to = klab.owner();
        if (msg.sender != to) revert NotOwner();
        uint256 amount = houseEarnings;
        if (amount == 0) revert NothingToWithdraw();
        houseEarnings = 0;
        _send(to, amount);
    }

    /// @notice THE K.LAB's share of the editions of skins finished from now on (at most MAX_FEE_BPS)
    function setFee(uint16 bps) external {
        if (msg.sender != klab.owner()) revert NotOwner();
        if (bps > MAX_FEE_BPS) revert BadFee();
        fee = bps;
        emit FeeSet(bps);
    }

    // ── Reading ───────────────────────────────────────────────────────────

    /// @notice The paint of K1N0 #id: density 0 means none (the clay)
    function paintOf(uint256 id) external view returns (uint16 density, bytes memory data, uint32 skin, address by, uint40 time) {
        TokenPaint storage p = _paint[id];
        if (p.density == 0) return (0, "", 0, address(0), 0);
        address[] storage chunks = p.skin == 0 ? p.chunks : _skins[p.skin - 1].chunks;
        return (p.density, _read(chunks), p.skin, p.by, p.time);
    }

    /// @notice The image of K1N0 #id's paint (a PNG's IDAT chunk, see KLabPaintArt; "" for the clay)
    function imageOf(uint256 id) external view returns (bytes memory) {
        TokenPaint storage p = _paint[id];
        if (p.density == 0) return "";
        return _code(p.skin == 0 ? p.image : _skins[p.skin - 1].image);
    }

    function skinInfo(uint32 skin) external view returns (address artist, string memory name, uint16 density, bool finished, uint256 bytes_) {
        Skin storage s = _skin(skin);
        return (s.artist, s.name, s.density, s.finished, _length(s.chunks));
    }

    /// @notice An edition skin's price and size: editions 0 for an open skin
    function skinSale(uint32 skin) external view returns (uint256 price, uint32 editions, uint32 sold) {
        Skin storage s = _skin(skin);
        return (s.price, s.editions, s.sold);
    }

    /// @notice THE K.LAB's share of a skin's editions, fixed when it was finished (basis points)
    function skinFee(uint32 skin) external view returns (uint256) {
        return _skin(skin).fee;
    }

    function skinData(uint32 skin) external view returns (bytes memory) {
        return _read(_skin(skin).chunks);
    }

    /// @notice A skin's image ("" until it is finished)
    function skinImage(uint32 skin) external view returns (bytes memory) {
        address t = _skin(skin).image;
        return t == address(0) ? bytes("") : _code(t);
    }

    function skinCount() external view returns (uint256) {
        return _skins.length;
    }

    /// @notice The size in px of face f (0-29) at `density`: the X's two bars then the black head
    /// blocks 0, 1, 2, 4; each: top, front, back, right, left. Sizes in thousandths, rounded half up.
    function faceSize(uint256 f, uint256 density) public pure returns (uint256 w, uint256 h) {
        bool bar = f < 10;
        uint256 k = f % 5; // 0 top, 1 front, 2 back, 3 right, 4 left
        (uint256 sx, uint256 sy, uint256 sz) = bar ? (3620, 620, 1000) : (1000, 800, 1000);
        (uint256 a, uint256 b) = k == 0 ? (sx, sz) : k < 3 ? (sx, sy) : (sz, sy);
        w = (a * density + 500) / 1000;
        h = (b * density + 500) / 1000;
        if (w == 0) w = 1;
        if (h == 0) h = 1;
    }

    /// @notice The pixels of the whole base at `density` (the most a paint can cover)
    function maxBytes(uint256 density) public pure returns (uint256 n) {
        for (uint256 f = 0; f < FACES; f++) {
            (uint256 w, uint256 h) = faceSize(f, density);
            n += w * h;
        }
    }

    // ── Inside ────────────────────────────────────────────────────────────

    function _onlyHolder(uint256 id) private view {
        address o = klab.ownerOf(id);
        if (msg.sender != o && !klab.isLookOperator(o, msg.sender)) revert NotHolder();
    }

    /// an image is one PNG IDAT chunk (length, "IDAT", the data, its CRC) and stays light; what it draws is the painter's
    function _checkImage(bytes calldata image) private pure {
        if (image.length < 12 || uint32(bytes4(image[0:4])) != image.length - 12 || bytes4(image[4:8]) != "IDAT") revert BadImage();
        if (image.length > MAX_IMAGE_BYTES) revert TooBig();
    }

    function _skin(uint32 skin) private view returns (Skin storage) {
        if (skin == 0 || skin > _skins.length) revert NoSkin();
        return _skins[skin - 1];
    }

    /// marketplaces refresh the K1N0 (needs this contract to be a KLab extension; never blocks painting)
    function _refresh(uint256 id) private {
        try klab.refreshMetadata(id, id) {} catch {}
    }

    /// data kept as the code of a new contract: a STOP byte, then the data (SSTORE2)
    function _write(bytes calldata data) private returns (address ptr) {
        bytes memory code = abi.encodePacked(hex"61", uint16(data.length + 1), hex"80600a3d393df300", data);
        assembly ("memory-safe") {
            ptr := create(0, add(code, 32), mload(code))
        }
        if (ptr == address(0)) revert TooBig();
    }

    function _send(address to, uint256 amount) private {
        (bool ok, ) = to.call{value: amount}("");
        if (!ok) revert SendFailed();
        emit Withdrawn(to, amount);
    }

    function _length(address[] storage chunks) private view returns (uint256 n) {
        for (uint256 i = 0; i < chunks.length; i++) n += chunks[i].code.length - 1;
    }

    function _read(address[] storage chunks) private view returns (bytes memory out) {
        out = new bytes(_length(chunks));
        uint256 at = 0;
        for (uint256 i = 0; i < chunks.length; i++) {
            address c = chunks[i];
            uint256 len = c.code.length - 1;
            assembly ("memory-safe") {
                extcodecopy(c, add(add(out, 32), at), 1, len)
            }
            at += len;
        }
    }

    function _code(address c) private view returns (bytes memory out) {
        uint256 len = c.code.length - 1;
        out = new bytes(len);
        assembly ("memory-safe") {
            extcodecopy(c, add(out, 32), 1, len)
        }
    }
}
