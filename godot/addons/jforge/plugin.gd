@tool
extends EditorPlugin
## jForge editor plugin: receives assets from jForge and opens them.

const Receiver := preload("res://addons/jforge/jforge_receiver.gd")
const JFORGE_SCHEME := "jforge://open"
const JFORGE_BUNDLE_ID := "com.jalatodeguerra.jforge"
const SETTING_APP_PATH := "jforge/app_path"
const LOCAL_WEB_PORTS: Array[int] = [5173, 4173, 1420]

var receiver: Node
var dock: VBoxContainer
var status_label: Label
var token_edit: LineEdit
var open_btn: Button
var recent_list: ItemList
var auto_open: CheckBox
var _recent: PackedStringArray = PackedStringArray()
var _opening := false
var _config_dialog: ConfirmationDialog
var _config_hint: Label
var _target_edit: LineEdit
var _config_open_on_save := false
var _file_dialog: EditorFileDialog


func _enter_tree() -> void:
	var es := EditorInterface.get_editor_settings()
	if not es.has_setting(SETTING_APP_PATH):
		es.set_setting(SETTING_APP_PATH, "")
	receiver = Receiver.new()
	add_child(receiver)
	receiver.web_root = _resolve_web_root(_get_saved_target())
	receiver.start()
	receiver.imported.connect(_on_imported)
	_build_dock()
	add_control_to_dock(DOCK_SLOT_RIGHT_UL, dock)
	_refresh_status()


func _exit_tree() -> void:
	if is_instance_valid(_file_dialog):
		_file_dialog.queue_free()
	if is_instance_valid(_config_dialog):
		_config_dialog.queue_free()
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

	var open_row := HBoxContainer.new()
	open_btn = Button.new()
	open_btn.text = "Open jForge"
	open_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	open_btn.pressed.connect(_on_open_jforge)
	open_row.add_child(open_btn)
	var pick_btn := Button.new()
	pick_btn.text = "..."
	pick_btn.tooltip_text = "Configure jForge desktop app or local webapp"
	pick_btn.pressed.connect(func(): _show_config_dialog(false))
	open_row.add_child(pick_btn)
	dock.add_child(open_row)
	_refresh_open_tooltip()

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


func _refresh_open_tooltip() -> void:
	if not is_instance_valid(open_btn):
		return
	var target := _get_saved_target()
	if target == "":
		open_btn.tooltip_text = "Open the jForge desktop app (or a running local webapp)"
	else:
		open_btn.tooltip_text = "Open jForge (%s)" % target


func _get_saved_target() -> String:
	var es := EditorInterface.get_editor_settings()
	if not es.has_setting(SETTING_APP_PATH):
		return ""
	return _normalize_target(str(es.get_setting(SETTING_APP_PATH)))


func _normalize_target(raw: String) -> String:
	var t := raw.strip_edges()
	if t == "":
		return ""
	var lower := t.to_lower()
	if lower.begins_with("localhost:") or lower.begins_with("127.0.0.1:") or lower.begins_with("[::1]:") or lower == "localhost" or lower == "127.0.0.1":
		return "http://" + t
	return t


func _resolve_web_root(target: String) -> String:
	if target == "" or target.contains("://"):
		return ""
	if DirAccess.dir_exists_absolute(target) and FileAccess.file_exists(target.path_join("index.html")):
		return target
	if target.get_file().to_lower() == "index.html" and FileAccess.file_exists(target):
		return target.get_base_dir()
	return ""


func _on_open_jforge() -> void:
	if _opening:
		return
	_opening = true
	if is_instance_valid(open_btn):
		open_btn.disabled = true
	var ok := await _try_open_jforge()
	_opening = false
	if is_instance_valid(open_btn):
		open_btn.disabled = false
	if not ok and is_inside_tree():
		_show_config_dialog(true)


func _try_open_jforge() -> bool:
	var saved := _get_saved_target()
	if saved != "":
		if _open_target(saved):
			return true
		push_warning("[jForge] Could not open configured target '%s'; trying auto-detection." % saved)
	if _open_desktop_app():
		return true
	return await _open_running_local_web()


func _open_target(target: String) -> bool:
	var lower := target.to_lower()
	if lower.begins_with("http://") or lower.begins_with("https://") or lower.begins_with("jforge://"):
		return OS.shell_open(target) == OK
	var web_root := _resolve_web_root(target)
	if web_root != "":
		receiver.web_root = web_root
		if not receiver.listening:
			push_warning("[jForge] Cannot open local web build because the receiver is not listening: %s" % receiver.last_error)
			return false
		return OS.shell_open("http://127.0.0.1:%d/app/" % receiver.port) == OK
	return _launch_path(target)


func _launch_path(path: String) -> bool:
	var os_name := OS.get_name()
	if os_name == "macOS" and path.ends_with(".app") and DirAccess.dir_exists_absolute(path):
		var out := []
		return OS.execute("open", PackedStringArray(["-a", path]), out) == 0
	if os_name == "Windows" and path.to_lower().ends_with(".lnk") and FileAccess.file_exists(path):
		return OS.shell_open(path) == OK
	if FileAccess.file_exists(path):
		return OS.create_process(path, PackedStringArray()) != -1
	return false


func _open_desktop_app() -> bool:
	var os_name := OS.get_name()
	if os_name == "Windows":
		return _open_desktop_windows()
	if os_name == "macOS":
		return _open_desktop_macos()
	return _open_desktop_linux()


func _open_desktop_windows() -> bool:
	var out := []
	if OS.execute("reg", PackedStringArray(["query", "HKCR\\jforge\\shell\\open\\command", "/ve"]), out) == 0:
		for entry in out:
			for line in str(entry).split("\n"):
				var idx := line.find("REG_EXPAND_SZ")
				var tag_len := 13
				if idx < 0:
					idx = line.find("REG_SZ")
					tag_len = 6
				if idx >= 0:
					var cmd := line.substr(idx + tag_len).strip_edges()
					var exe := _extract_windows_exe(cmd)
					if exe != "" and (exe.contains("%") or FileAccess.file_exists(exe)):
						if OS.shell_open(JFORGE_SCHEME) == OK:
							return true
	var bases: Array[String] = []
	var local_app := OS.get_environment("LOCALAPPDATA")
	if local_app != "":
		bases.append(local_app.path_join("jForge"))
		bases.append(local_app.path_join("Programs/jForge"))
	var prog_files := OS.get_environment("ProgramFiles")
	if prog_files != "":
		bases.append(prog_files.path_join("jForge"))
	var prog_files_x86 := OS.get_environment("ProgramFiles(x86)")
	if prog_files_x86 != "":
		bases.append(prog_files_x86.path_join("jForge"))
	for base in bases:
		for exe_name in ["jforge.exe", "jForge.exe"]:
			var candidate := base.path_join(exe_name)
			if _launch_path(candidate):
				return true
	return false


func _extract_windows_exe(cmd: String) -> String:
	if cmd == "":
		return ""
	if cmd.begins_with("\""):
		var end := cmd.find("\"", 1)
		if end > 1:
			return cmd.substr(1, end - 1)
		return ""
	var exe_idx := cmd.to_lower().find(".exe")
	if exe_idx >= 0:
		return cmd.substr(0, exe_idx + 4).strip_edges()
	return cmd.split(" ")[0]


func _open_desktop_macos() -> bool:
	var out := []
	if OS.execute("open", PackedStringArray(["-b", JFORGE_BUNDLE_ID]), out) == 0:
		return true
	var candidates: Array[String] = ["/Applications/jForge.app"]
	var home := OS.get_environment("HOME")
	if home != "":
		candidates.append(home.path_join("Applications/jForge.app"))
	for candidate in candidates:
		if _launch_path(candidate):
			return true
	return false


func _open_desktop_linux() -> bool:
	var out := []
	if OS.execute("xdg-mime", PackedStringArray(["query", "default", "x-scheme-handler/jforge"]), out) == 0:
		var desktop_file := ""
		for entry in out:
			for line in str(entry).split("\n"):
				var trimmed := line.strip_edges()
				if trimmed != "":
					desktop_file = trimmed
					break
			if desktop_file != "":
				break
		if desktop_file != "" and _desktop_entry_exec_exists(desktop_file):
			if OS.shell_open(JFORGE_SCHEME) == OK:
				return true
	var home := OS.get_environment("HOME")
	var candidates: Array[String] = ["/usr/bin/jforge", "/usr/local/bin/jforge"]
	if home != "":
		candidates.append(home.path_join(".local/bin/jforge"))
	var path_hit := _find_in_path("jforge")
	if path_hit != "":
		candidates.append(path_hit)
	for candidate in candidates:
		if _launch_path(candidate):
			return true
	if home != "":
		var apps_dir := home.path_join("Applications")
		var d := DirAccess.open(apps_dir)
		if d != null:
			var best := ""
			var best_time := -1
			d.list_dir_begin()
			var fn := d.get_next()
			while fn != "":
				if not d.current_is_dir():
					var low := fn.to_lower()
					if low.begins_with("jforge") and low.ends_with(".appimage"):
						var full := apps_dir.path_join(fn)
						var mtime := FileAccess.get_modified_time(full)
						if mtime > best_time:
							best_time = mtime
							best = full
				fn = d.get_next()
			d.list_dir_end()
			if best != "" and _launch_path(best):
				return true
	return false


func _desktop_entry_exec_exists(desktop_file: String) -> bool:
	var dirs: Array[String] = []
	var data_home := OS.get_environment("XDG_DATA_HOME")
	var home := OS.get_environment("HOME")
	if data_home == "" and home != "":
		data_home = home.path_join(".local/share")
	if data_home != "":
		dirs.append(data_home.path_join("applications"))
	var data_dirs := OS.get_environment("XDG_DATA_DIRS")
	if data_dirs == "":
		data_dirs = "/usr/local/share:/usr/share"
	for entry in data_dirs.split(":"):
		if entry != "":
			dirs.append(entry.path_join("applications"))
	for dir in dirs:
		var path := dir.path_join(desktop_file)
		if not FileAccess.file_exists(path):
			continue
		var f := FileAccess.open(path, FileAccess.READ)
		if f == null:
			continue
		var text := f.get_as_text()
		f.close()
		for line in text.split("\n"):
			var trimmed := line.strip_edges()
			if trimmed.begins_with("Exec="):
				var cmd := _extract_desktop_exec(trimmed.substr(5).strip_edges())
				if cmd == "":
					return false
				if cmd.begins_with("/"):
					return FileAccess.file_exists(cmd)
				return _find_in_path(cmd) != ""
		return false
	return false


func _extract_desktop_exec(exec_line: String) -> String:
	var tokens: Array[String] = []
	var cur := ""
	var quote := ""
	var escaped := false
	for i in range(exec_line.length()):
		var ch := exec_line[i]
		if escaped:
			cur += ch
			escaped = false
		elif ch == "\\" and quote != "'":
			escaped = true
		elif quote != "":
			if ch == quote:
				quote = ""
			else:
				cur += ch
		elif ch == "\"" or ch == "'":
			quote = ch
		elif ch == " " or ch == "\t":
			if cur != "":
				tokens.append(cur)
				cur = ""
		else:
			cur += ch
	if cur != "":
		tokens.append(cur)
	if tokens.is_empty():
		return ""
	var idx := 0
	if tokens[0] == "env":
		idx = 1
		while idx < tokens.size() and tokens[idx].contains("=") and not tokens[idx].begins_with("/"):
			idx += 1
	return tokens[idx] if idx < tokens.size() else ""


func _find_in_path(exe_name: String) -> String:
	var sep := ";" if OS.get_name() == "Windows" else ":"
	for dir in OS.get_environment("PATH").split(sep):
		if dir != "":
			var candidate := dir.path_join(exe_name)
			if FileAccess.file_exists(candidate):
				return candidate
	return ""


func _open_running_local_web() -> bool:
	var state := {"pending": 0, "found_port": 0}
	var reqs: Array[HTTPRequest] = []
	var hosts: Array[String] = ["127.0.0.1", "[::1]"]
	for port in LOCAL_WEB_PORTS:
		for host in hosts:
			var req := HTTPRequest.new()
			req.timeout = 0.35
			add_child(req)
			reqs.append(req)
			state["pending"] = int(state["pending"]) + 1
			req.request_completed.connect(func(result: int, code: int, _headers: PackedStringArray, body: PackedByteArray):
				if result == HTTPRequest.RESULT_SUCCESS and code == 200 and int(state["found_port"]) == 0:
					if body.get_string_from_utf8().contains("<title>jForge</title>"):
						state["found_port"] = port
				state["pending"] = int(state["pending"]) - 1)
			var url := "http://%s:%d/" % [host, port]
			if req.request(url) != OK:
				state["pending"] = int(state["pending"]) - 1
	var deadline := Time.get_ticks_msec() + 450
	while int(state["found_port"]) == 0 and int(state["pending"]) > 0 and Time.get_ticks_msec() < deadline:
		if not is_inside_tree():
			break
		await get_tree().process_frame
	for req in reqs:
		if is_instance_valid(req):
			req.cancel_request()
			req.queue_free()
	var found_port := int(state["found_port"])
	if found_port > 0:
		return OS.shell_open("http://localhost:%d/" % found_port) == OK
	return false


func _ensure_config_dialog() -> void:
	if is_instance_valid(_config_dialog):
		return
	_config_dialog = ConfirmationDialog.new()
	_config_dialog.title = "Open jForge"
	var vb := VBoxContainer.new()
	vb.custom_minimum_size = Vector2(440, 0)
	_config_hint = Label.new()
	_config_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	vb.add_child(_config_hint)
	_target_edit = LineEdit.new()
	_target_edit.placeholder_text = "Auto-detect (desktop app, then local dev server)"
	_target_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	vb.add_child(_target_edit)
	var btn_row := HBoxContainer.new()
	var browse_app := Button.new()
	browse_app.text = "Browse App..."
	browse_app.pressed.connect(_open_app_picker)
	btn_row.add_child(browse_app)
	var browse_web := Button.new()
	browse_web.text = "Browse Web Build..."
	browse_web.pressed.connect(_open_web_dir_picker)
	btn_row.add_child(browse_web)
	var auto_btn := Button.new()
	auto_btn.text = "Auto"
	auto_btn.pressed.connect(func(): _target_edit.text = "")
	btn_row.add_child(auto_btn)
	vb.add_child(btn_row)
	_config_dialog.add_child(vb)
	_config_dialog.confirmed.connect(_on_config_confirmed)
	EditorInterface.get_base_control().add_child(_config_dialog)


func _show_config_dialog(not_found: bool) -> void:
	_ensure_config_dialog()
	_config_open_on_save = not_found
	if not_found:
		_config_hint.text = "Could not find the jForge desktop app or a running local dev server. Select the desktop app, choose a built local web folder (dist/), enter a local URL, or leave blank to auto-detect."
		_config_dialog.ok_button_text = "Save & Open"
	else:
		_config_hint.text = "Leave blank to auto-detect the jForge desktop app (or a running local dev server). You can also set a desktop app path, a built local web folder (dist/), or a local URL."
		_config_dialog.ok_button_text = "Save"
	_target_edit.text = _get_saved_target()
	_config_dialog.popup_centered()


func _on_config_confirmed() -> void:
	var val := _normalize_target(_target_edit.text)
	EditorInterface.get_editor_settings().set_setting(SETTING_APP_PATH, val)
	receiver.web_root = _resolve_web_root(val)
	_refresh_open_tooltip()
	if _config_open_on_save:
		call_deferred("_on_open_jforge")


func _ensure_file_dialog() -> void:
	if is_instance_valid(_file_dialog):
		return
	_file_dialog = EditorFileDialog.new()
	_file_dialog.access = EditorFileDialog.ACCESS_FILESYSTEM
	_file_dialog.file_selected.connect(func(p: String): _target_edit.text = p)
	_file_dialog.dir_selected.connect(func(p: String): _target_edit.text = p)
	EditorInterface.get_base_control().add_child(_file_dialog)


func _open_app_picker() -> void:
	_ensure_file_dialog()
	_file_dialog.clear_filters()
	var os_name := OS.get_name()
	if os_name == "Windows":
		_file_dialog.file_mode = EditorFileDialog.FILE_MODE_OPEN_FILE
		_file_dialog.add_filter("*.exe", "Executable")
	elif os_name == "macOS":
		_file_dialog.file_mode = EditorFileDialog.FILE_MODE_OPEN_ANY
		_file_dialog.current_dir = "/Applications"
	else:
		_file_dialog.file_mode = EditorFileDialog.FILE_MODE_OPEN_FILE
	_file_dialog.title = "Select jForge Desktop App"
	_file_dialog.popup_file_dialog()


func _open_web_dir_picker() -> void:
	_ensure_file_dialog()
	_file_dialog.clear_filters()
	_file_dialog.file_mode = EditorFileDialog.FILE_MODE_OPEN_DIR
	_file_dialog.title = "Select Local jForge Web Build Folder"
	_file_dialog.popup_file_dialog()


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
