@tool
extends RefCounted

# Only primitive data crosses the boundary. A Studio file never names a
# script, a resource to instantiate, a method to call, or a filesystem root.
static func load_data(path: String) -> Dictionary:
	if not path.begins_with("res://") or path.contains("..") or not path.ends_with(".json"):
		return {}
	var input := FileAccess.open(path, FileAccess.READ)
	if input == null or input.get_length() > 512 * 1024:
		return {}
	var data: Variant = JSON.parse_string(input.get_as_text())
	if not data is Dictionary or data.get("format") != "studio-values-1" or data.get("engine") != "godot":
		return {}
	if not data.get("project") is String or not data.get("plugin") is String or not data.get("version") is float:
		return {}
	var values: Variant = data.get("values")
	if not values is Dictionary or values.is_empty() or values.size() > 32:
		return {}
	var allowed := RegEx.create_from_string("^[a-z][a-z0-9_]{0,47}$")
	for key in values:
		if allowed.search(key) == null or key in ["constructor", "prototype"]:
			return {}
		var value: Variant = values[key]
		if value is String and value.length() <= 500:
			continue
		if not value is float or not is_finite(value) or absf(value) > 1e12:
			return {}
	return data

static func properties(node: Object, values: Dictionary) -> Dictionary:
	var result := {}
	# Editor placeholders omit USAGE_SCRIPT_VARIABLE on the node. Inspect
	# the attached script directly, never the engine's own properties.
	var script: Script = node.get_script()
	if script == null:
		return result
	for info in script.get_script_property_list():
		if not (info.usage & PROPERTY_USAGE_EDITOR) or not (info.usage & PROPERTY_USAGE_STORAGE):
			continue
		var key := String(info.name)
		if not values.has(key):
			continue
		var v: Variant = values[key]
		match info.type:
			TYPE_INT:
				if (v is float or v is int) and float(v) == floorf(v):
					result[key] = int(v)
			TYPE_FLOAT:
				if v is float or v is int:
					result[key] = float(v)
			TYPE_STRING:
				if v is String:
					result[key] = v
			TYPE_COLOR:
				if v is String and v.length() == 7 and v.begins_with("#") and Color.html_is_valid(v):
					result[key] = Color.html(v)
	return result

static func report(config: Dictionary, observed: Dictionary) -> String:
	if config.is_empty() or observed.size() != config["values"].size():
		return ""
	var out := config.duplicate(true)
	out.format = "studio-runtime-1"
	out["values"] = observed
	var file := FileAccess.open("user://lantern-guard-godot-report.json", FileAccess.WRITE)
	if file == null:
		return ""
	file.store_string(JSON.stringify(out,"  "))
	file.flush()
	return ProjectSettings.globalize_path(file.get_path())
