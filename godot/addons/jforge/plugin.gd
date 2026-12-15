@tool
extends EditorPlugin
## jForge editor plugin: receives assets from the jForge web app and opens them.

const Receiver := preload("res://addons/jforge/jforge_receiver.gd")
const JFORGE_URL := "https://jalatodeguerra.github.io/jForge/"

var receiver: Node
var dock: VBoxContainer
var status_label: Label
var token_edit: LineEdit
var recent_list: ItemList
var auto_open: CheckBox
var _recent: PackedStringArray = PackedStringArray()


func _enter_tree() -> void:
	receiver = Receiver.new()
	add_child(receiver)
	receiver.start()
	receiver.imported.connect(_on_imported)
	_build_dock()
	add_control_to_dock(DOCK_SLOT_RIGHT_UL, dock)
	_refresh_status()


func _exit_tree() -> void:
	if dock != null:
		remove_control_from_docks(dock)
		dock.queue_free()
	if receiver != null:
		receiver.stop()
		receiver.queue_free()


func _build_dock() -> void:
	dock = VBoxContainer.new()
	dock.name = "jForge"

	status_label = Label.new()
	status_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	dock.add_child(status_label)

	var tl := Label.new()
	tl.text = "Pairing token (paste it into jForge → Godot):"
	tl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	dock.add_child(tl)

	var row := HBoxContainer.new()
	token_edit = LineEdit.new()
	token_edit.editable = false
	token_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(token_edit)
	var copy := Button.new()
	copy.text = "Copy"
	copy.pressed.connect(func(): DisplayServer.clipboard_set(receiver.token))
	row.add_child(copy)
	var regen := Button.new()
	regen.text = "New"
	regen.tooltip_text = "Generate a new token (the old one stops working)"
	regen.pressed.connect(func():
		receiver.regenerate_token()
		_refresh_status())
	row.add_child(regen)
	dock.add_child(row)

	auto_open = CheckBox.new()
	auto_open.text = "Open scene after import"
	auto_open.button_pressed = true
	dock.add_child(auto_open)

	var open_btn := Button.new()
	open_btn.text = "Open jForge in browser"
	open_btn.pressed.connect(func(): OS.shell_open(JFORGE_URL))
	dock.add_child(open_btn)

	var rl := Label.new()
	rl.text = "Imported (double-click to open):"
	dock.add_child(rl)
	recent_list = ItemList.new()
	recent_list.custom_minimum_size = Vector2(0, 120)
	recent_list.size_flags_vertical = Control.SIZE_EXPAND_FILL
	recent_list.item_activated.connect(func(i: int): EditorInterface.open_scene_from_path(_recent[i]))
	dock.add_child(recent_list)


func _refresh_status() -> void:
	if receiver.listening:
		status_label.text = "Listening on 127.0.0.1:%d" % receiver.port
	else:
		status_label.text = receiver.last_error
	token_edit.text = receiver.token


func _on_imported(scene_path: String, files: PackedStringArray) -> void:
	print("[jForge] imported %d files" % files.size())
	if scene_path == "":
		return
	if not _recent.has(scene_path):
		_recent.append(scene_path)
		recent_list.add_item(scene_path.get_file().get_basename())
	_open_when_ready(scene_path)


func _open_when_ready(scene_path: String) -> void:
	var fs := EditorInterface.get_resource_filesystem()
	fs.scan()
	while fs.is_scanning():
		await get_tree().process_frame
	await get_tree().create_timer(0.8).timeout
	if not auto_open.button_pressed:
		return
	if scene_path in EditorInterface.get_open_scenes():
		EditorInterface.reload_scene_from_path(scene_path)
	else:
		EditorInterface.open_scene_from_path(scene_path)
