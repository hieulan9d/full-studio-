"""Cảnh nào dùng clip video thay ảnh. {chỉ số cảnh: (khoá ảnh cũ để đối chiếu, tệp clip, giây bắt đầu trong clip, loại)}
loại 'ai' = clip AI (gắn nhãn イメージ), 'real' = tư liệu thật Hải quân Mỹ/DVIDS (ghi credit)."""
R = "tu-lieu-that/"
A = "video-ai/"
KLIP = {
    # --- tư liệu thật (public domain, DVIDS) ---
    3: ("harbor", R + "DOD_102657902.mp4", 30, "real"),          # USS Ohio rời cảng
    16: ("spotted", R + "DOD_104246734.mp4", 117, "real"),       # lính quan sát bằng ống nhòm
    27: ("missile_deck", R + "DOD_111209225.mp4", 27, "real"),   # tên lửa phóng từ biển
    72: ("periscope", R + "DOD_111209225.mp4", 15, "real"),      # thủy thủ bên kính tiềm vọng
    73: ("missile_sub_deep", R + "DOD_111209225.mp4", 45, "real"),
    83: ("valve_hand", R + "DOD_111209225.mp4", 6, "real"),      # tay quay vô lăng
    86: ("long_patrol", R + "DOD_104246734.mp4", 235, "real"),
    91: ("lone_patrol", R + "DOD_104246734.mp4", 262, "real"),
    # --- clip AI (Flow) ---
    4: ("surface", A + "surface.mp4", 0, "ai"),
    17: ("reactor_glow", A + "reactor_glow.mp4", 0, "ai"),
    23: ("ice_under", A + "ice_under.mp4", 0, "ai"),
    38: ("galley_smoke", A + "galley_smoke.mp4", 0, "ai"),
    43: ("fire_drill", A + "fire_drill.mp4", 0, "ai"),
    58: ("food_loading2", A + "food_loading2.mp4", 0, "ai"),
    60: ("mess_laugh", A + "mess_laugh.mp4", 0, "ai"),
    65: ("clock_red", A + "clock_red.mp4", 0, "ai"),
    67: ("tired_watch", A + "tired_watch.mp4", 0, "ai"),
    69: ("bunk_room", A + "bunk_room.mp4", 0, "ai"),
    79: ("sonar_screen", A + "sonar_screen.mp4", 0, "ai"),
    94: ("jp_sea", A + "jp_sea.mp4", 0, "ai"),
    97: ("periscope_depth", A + "periscope.mp4", 0, "ai"),
    98: ("silent_run", A + "silent_run.mp4", 0, "ai"),
    105: ("sunset_sub", A + "sunset_sub.mp4", 0, "ai"),
}
