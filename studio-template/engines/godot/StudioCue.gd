# Local player for Studio's studio-cue-1 packs. Add one instance per loaded
# event or clip. Decisions about when to play and which UI to animate belong
# to the game. No target, script or resource path is evaluated from the JSON.
extends Node

signal triggered(event_id: String, screen_id: String, layer_id: String)
signal finished(id: String)

const EFFECT_MS := 400
const SHAKE := [0.0, -6.0, 6.0, -3.0, 3.0, 0.0]

var cue_id := ""
var title := ""
var screen_id := ""
var layer_id := ""
var trigger_ms := -1
var duration_ms := 0
var elapsed_ms := 0
var current_frame := -1
var playing := false
var loop := false
var reduce_motion := false
var voice := AudioStreamPlayer.new()

var _frames: Array[AtlasTexture] = []
var _ends: Array[int] = []
var _sprite: CanvasItem
var _target: Control
var _effect := ""
var _active_effect := ""
var _saved := {}
var _sent := false
var _clock := 0.0
var _generation := 0

func _ready() -> void:
	add_child(voice)
	set_process(false)

func _exit_tree() -> void:
	stop()

func _integer(n: Variant, low: int, high: int) -> bool:
	return (n is int or n is float) and n >= low and n <= high and floor(n) == n

func _matches(value: Variant, expected: String) -> bool:
	return value is String and value == expected

func _uuid(value: Variant) -> bool:
	return value is String and value.length() == 36 and RegEx.create_from_string(
		"(?i)^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$"
	).search(value) != null

# Only raw local bytes are allowed. In particular, do not use load() on
# manifest values. Reject links, traversal, absolute paths and oversized data.
func _bytes(path: String, limit: int) -> PackedByteArray:
	if not path.begins_with("res://") or path.contains("\\"):
		return PackedByteArray()
	var directory := DirAccess.open("res://")
	var parts := path.trim_prefix("res://").split("/")
	for i in range(parts.size()):
		var part := parts[i]
		if directory == null or part.is_empty() or part.begins_with(".") or part.contains(":") or directory.is_link(part):
			return PackedByteArray()
		if i + 1 < parts.size() and directory.change_dir(part) != OK:
			return PackedByteArray()
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null or file.get_length() > limit:
		return PackedByteArray()
	return file.get_buffer(file.get_length())

func _load_clip(folder: String, clip: Dictionary, media: Array) -> bool:
	if not _uuid(clip.get("id")) or not clip.get("sheet") is String or not clip.get("loop") is bool:
		return false
	var sheet: String = clip.sheet
	var version := sheet.get_file().get_basename()
	if not _uuid(version) or sheet != "media/" + version + ".png":
		return false
	if not media.any(func(m): return m is Dictionary and _matches(m.get("version"), version) and _matches(m.get("path"), sheet)):
		return false
	if not _integer(clip.get("width"), 1, 4096) or not _integer(clip.get("height"), 1, 4096):
		return false
	if not clip.get("frames") is Array or clip.frames.size() < 1 or clip.frames.size() > 256:
		return false
	var png := _bytes(folder.path_join(sheet), 8388608)
	if png.size() < 57 or png.slice(0, 8).hex_encode() != "89504e470d0a1a0a":
		return false
	# Bound the PNG header before decoding. PNG dimensions are big-endian.
	if png.slice(16, 24).hex_encode() != "%08x%08x" % [int(clip.width), int(clip.height)]:
		return false
	var image := Image.new()
	if image.load_png_from_buffer(png) != OK or image.get_size() != Vector2i(clip.width, clip.height):
		return false
	var sheet_texture := ImageTexture.create_from_image(image)
	for frame in clip.frames:
		if not frame is Dictionary or not _integer(frame.get("durationMs"), 16, 5000):
			return false
		for axis in ["x", "y", "width", "height"]:
			if not _integer(frame.get(axis), 0 if axis in ["x", "y"] else 1, 4096):
				return false
		if frame.x + frame.width > clip.width or frame.y + frame.height > clip.height:
			return false
		var texture := AtlasTexture.new()
		texture.atlas = sheet_texture
		texture.filter_clip = true
		texture.region = Rect2(frame.x, frame.y, frame.width, frame.height)
		_frames.append(texture)
		duration_ms += int(frame.durationMs)
		_ends.append(duration_ms)
	loop = clip.loop
	return _integer(clip.get("durationMs"), duration_ms, duration_ms)

func _load_mix(folder: String, event: Dictionary) -> bool:
	if not _matches(event.mix, "mix.wav"):
		return false
	var wav := _bytes(folder.path_join("mix.wav"), 44 + 45000 * 48)
	if wav.size() < 46 or wav.size() % 2 != 0 or wav.slice(0, 4).get_string_from_ascii() != "RIFF":
		return false
	if wav.decode_u32(4) != wav.size() - 8 or wav.decode_u32(40) != wav.size() - 44:
		return false
	# Studio writes a 44-byte RIFF header with mono PCM16 at 24 kHz.
	if wav.slice(8, 40).hex_encode() != "57415645666d74201000000001000100c05d000080bb00000200100064617461":
		return false
	var length_ms := ceili((wav.size() - 44) / 48.0)
	if not _integer(event.get("durationMs"), length_ms, length_ms):
		return false
	var mix := AudioStreamWAV.new()
	mix.format = AudioStreamWAV.FORMAT_16_BITS
	mix.mix_rate = 24000
	mix.stereo = false
	mix.data = wav.slice(44)
	voice.stream = mix
	duration_ms = maxi(duration_ms, trigger_ms + length_ms)
	return true

func _load_event(folder: String, event: Dictionary, clip: Dictionary) -> bool:
	if not _uuid(event.get("id")):
		return false
	if clip.is_empty() and event.get("clip") != null:
		return false
	if not clip.is_empty() and not _matches(event.get("clip"), clip.id):
		return false
	if not _integer(event.get("frame"), 0, maxi(0, _frames.size() - 1)):
		return false
	trigger_ms = _ends[int(event.frame) - 1] if event.frame > 0 else 0
	if not _integer(event.get("atMs"), trigger_ms, trigger_ms):
		return false
	if event.has("mix") and not _load_mix(folder, event):
		return false
	if event.has("ui"):
		var ui = event.ui
		if not ui is Dictionary or not _uuid(ui.get("screen")) or ui.get("effect") not in ["pulse", "shake", "flash"]:
			return false
		if ui.get("layer") != null and not _uuid(ui.layer):
			return false
		screen_id = ui.screen
		layer_id = ui.layer if ui.get("layer") != null else ""
		_effect = ui.effect
		duration_ms = maxi(duration_ms, trigger_ms + EFFECT_MS)
	loop = false
	return duration_ms > 0

func open(folder: String = "res://") -> bool:
	stop()
	cue_id = ""
	screen_id = ""
	layer_id = ""
	_effect = ""
	title = ""
	_target = null
	voice.stream = null
	_frames.clear()
	_ends.clear()
	trigger_ms = -1
	duration_ms = 0
	current_frame = -1
	loop = false
	var raw := _bytes(folder.path_join("cue.json"), 524288)
	if raw.is_empty():
		return false
	var data = JSON.parse_string(raw.get_string_from_utf8())
	if not data is Dictionary or not _matches(data.get("format"), "studio-cue-1") or not data.get("media") is Array:
		return false
	var clip = data.get("clip", {})
	var event = data.get("event", {})
	if not clip is Dictionary or not event is Dictionary or data.media.size() > 9:
		return false
	if data.has("clip") and not _load_clip(folder, clip, data.media):
		return false
	if data.has("event") and not _load_event(folder, event, clip):
		return false
	var entry: Dictionary = event if data.has("event") else clip
	if not entry.get("name") is String or not _uuid(entry.get("id")):
		return false
	title = entry.name.left(160)
	cue_id = entry.id
	return true

# A blank layer denotes a whole screen. These IDs are not node paths.
func bind_ui(screen: String, layer: String, control: Control) -> bool:
	if playing or cue_id.is_empty() or screen_id.is_empty() or screen != screen_id or layer != layer_id:
		return false
	_target = control
	return true

func draw_first(sprite: CanvasItem) -> bool:
	if cue_id.is_empty() or _frames.is_empty() or not (sprite is Sprite2D or sprite is TextureRect):
		return false
	sprite.texture = _frames[0]
	return true

func play(id: String, sprite: CanvasItem = null) -> bool:
	if not is_inside_tree() or cue_id.is_empty() or id != cue_id:
		return false
	if not _frames.is_empty() and not (sprite is Sprite2D or sprite is TextureRect):
		return false
	stop()
	_sprite = sprite
	_sent = false
	_clock = 0.0
	current_frame = -1
	playing = true
	set_process(true)
	_process(0.0)
	return true

func stop() -> void:
	_generation += 1
	set_process(false)
	playing = false
	voice.stop()
	_restore()
	_sprite = null

func _restore() -> void:
	if not _saved.is_empty() and is_instance_valid(_target):
		for property in _saved:
			_target.set(property, _saved[property])
	_saved.clear()

func _feedback(ms: int) -> void:
	if ms >= EFFECT_MS:
		_restore()
		return
	if not is_instance_valid(_target) or _effect.is_empty():
		return
	var progress := ms / float(EFFECT_MS)
	var envelope := sin(PI * progress)
	match _active_effect:
		"flash":
			if _saved.is_empty():
				_saved = {"modulate": _target.modulate}
			var light := 1.0 + 0.65 * envelope
			_target.modulate = _saved.modulate * Color(light, light, light, 1)
		"pulse":
			if _saved.is_empty():
				_saved = {"scale": _target.scale, "pivot_offset": _target.pivot_offset}
				_target.pivot_offset = _target.size / 2.0
			_target.scale = _saved.scale * (1.0 + 0.12 * envelope)
		"shake":
			if _saved.is_empty():
				_saved = {"position": _target.position}
			var i := floori(progress * 5)
			_target.position = _saved.position + Vector2(lerpf(SHAKE[i], SHAKE[i + 1], progress * 5 - i), 0)

func _process(delta: float) -> void:
	if not playing:
		return
	_clock += delta * 1000.0
	elapsed_ms = floori(_clock + 0.00001)
	if loop:
		elapsed_ms %= duration_ms
	if not _frames.is_empty() and is_instance_valid(_sprite):
		var index := 0
		while index < _frames.size() - 1 and elapsed_ms >= _ends[index]:
			index += 1
		if current_frame != index:
			current_frame = index
			_sprite.texture = _frames[index]
	if trigger_ms >= 0 and elapsed_ms >= trigger_ms:
		if not _sent:
			_sent = true
			_active_effect = "flash" if reduce_motion else _effect
			if voice.stream:
				voice.play()
			var generation := _generation
			triggered.emit(cue_id, screen_id, layer_id)
			if generation != _generation:
				return
		_feedback(elapsed_ms - trigger_ms)
	if not loop and elapsed_ms >= duration_ms:
		set_process(false)
		playing = false
		_sprite = null
		finished.emit(cue_id)
