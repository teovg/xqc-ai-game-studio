@tool
extends EditorPlugin

const Reader = preload("res://addons/studio_values/values.gd")
const ACTION := "Studio · Import game values…"
var picker: EditorFileDialog
var confirm: ConfirmationDialog
var target: Node
var expected := {}
var changes := {}

func _enter_tree() -> void:
	picker = EditorFileDialog.new()
	picker.file_mode = EditorFileDialog.FILE_MODE_OPEN_FILE
	picker.access = EditorFileDialog.ACCESS_RESOURCES
	picker.add_filter("*.json", "Studio values")
	picker.file_selected.connect(_preview)
	confirm = ConfirmationDialog.new()
	confirm.title = "Review Studio values"
	confirm.ok_button_text = "Apply to selected node"
	confirm.confirmed.connect(_apply)
	get_editor_interface().get_base_control().add_child(picker)
	get_editor_interface().get_base_control().add_child(confirm)
	add_tool_menu_item(ACTION, _choose)

func _exit_tree() -> void:
	remove_tool_menu_item(ACTION)
	picker.queue_free()
	confirm.queue_free()

func _selected() -> Node:
	var nodes := get_editor_interface().get_selection().get_selected_nodes()
	return nodes[0] if nodes.size() == 1 else null

func _choose() -> void:
	target = _selected()
	if not is_instance_valid(target):
		_notice("Select a single node with exported script variables.")
		return
	picker.popup_centered_ratio(0.65)

func _notice(text: String) -> void:
	changes.clear()
	confirm.get_ok_button().disabled = true
	confirm.dialog_text = text
	confirm.popup_centered()

func _preview(path: String) -> void:
	if not is_instance_valid(target) or target != _selected():
		_notice("The selection changed. Select a node and try again.")
		return
	var data: Dictionary = Reader.load_data(path)
	if data.is_empty():
		_notice("Choose an intact Studio values file exported for Godot.")
		return
	changes = Reader.properties(target, data["values"])
	expected.clear()
	var lines := PackedStringArray()
	lines.append("%s · %s" % [target.name, data.plugin])
	for key in changes.keys():
		var old: Variant = target.get(key)
		if old == changes[key]:
			changes.erase(key)
			continue
		expected[key] = old
		lines.append("%s     %s  →  %s" % [key, str(old).left(50), str(changes[key]).left(50)])
	if changes.is_empty():
		_notice("No changes to matching exported fields.")
		return
	confirm.dialog_text = "\n".join(lines)
	confirm.get_ok_button().disabled = false
	confirm.popup_centered()

func _apply() -> void:
	if changes.is_empty() or not is_instance_valid(target) or target != _selected():
		return
	for key in expected:
		if target.get(key) != expected[key]:
			push_warning("Studio values were not applied. The node changed during review.")
			return
	var history := get_undo_redo()
	history.create_action("Apply Studio values", UndoRedo.MERGE_DISABLE, target)
	for key in changes:
		history.add_do_property(target, key, changes[key])
		history.add_undo_property(target, key, expected[key])
	history.commit_action()
	changes.clear()
