# Kết quả worker y-te (GĐ2)

Ba kit xong: `tu-van-hiem-muon`, `hang-thu-pharma`, `dinh-duong-chi-hau`. Chưa commit.

## File đã chuyển/gộp/sửa
| Từ | Đến | Ghi chú |
|---|---|---|
| `.claude/skills/video-tu-van-hiem-muon/scripts/{hiem_muon,do_hoa,hieu_ung}.py` | `skills/tu-van-hiem-muon/tools/` | `git mv`; xóa `__pycache__` |
| `.../references/{kich-ban-va-prompt,kiem-va-bao-cao}.md` | `skills/tu-van-hiem-muon/knowledge/` | |
| `skills/tu-van-hiem-muon/{ref-notes,NGUOI-DAN}.md` | `knowledge/` | |
| Thân `SKILL.md` của `video-tu-van-hiem-muon` | `skills/tu-van-hiem-muon/AGENTS.md` (mới) | kit chưa có AGENTS; SKILL.md gốc chỉ còn lối vào mỏng |
| `skills/hang-thu-pharma/{ref-notes.md, mau/}` | `knowledge/ref-notes.md`, `templates/` | "Ba điều không được bỏ" từ SKILL.md gộp vào `AGENTS.md` + mục Đầu ra |
| `.claude/skills/video-hang-thu-pharma/SKILL.md` | thu gọn theo khuôn | frontmatter giữ nguyên |
| `skills/dinh-duong-chi-hau/{ref-notes.md, NGUOI-DAN.md, mau/}` | `knowledge/`, `knowledge/`, `templates/` | |
| Mới ở cả 3 kit | `skill.json`, `CHANGELOG.md` (dòng 2026-12-12) | `memory/` đã đủ 5 file sẵn, không đụng |
Đã sửa tham chiếu nội bộ trong `PHONG-CACH.md`, `AGENTS.md`, `templates/kich-ban.md` của từng kit.

## Sửa script (tu-van-hiem-muon)
- `hiem_muon.py`: `KIT` = thư mục cha của `tools/`; `ROOT` = `KIT/../..` (còn dư, chỉ để tương thích); `SFXDIR = KIT/../_shared/audio/sfx`; `ting` lấy `KIT/assets/sfx`.
- `do_hoa.py`: `ICON_DIR = dirname(__file__)/../assets/icon`.
- Kiểm: `py_compile` 3 file qua; import `hiem_muon` in ra `KIT`, `SFXDIR`, `assets/sfx`, icon đều tồn tại. `dung.py` của hang-thu-pharma và dinh-duong-chi-hau `py_compile` qua.
- `PROJECTS_ROOT`: không thêm vì `hiem_muon.py` nhận `<du_an>` làm tham số, không có đầu ra cứng.

## Quyết định gộp luật lệch
- `PHONG-CACH.md` tu-van ghi "Chưa dựng thử video nào" lệch với skill (đã làm 16 video): theo skill, sửa dòng đó và ghi trong AGENTS.md rằng AGENTS thắng PHONG-CACH khi lệch.
- Skill nói người dùng tự bấm tạo Flow, trái với quy ước chung "AI tạo trực tiếp trên Brave": giữ nguyên luật skill, ghi rõ lý do trong AGENTS.md.

## Việc cho lead (file ngoài phạm vi)
- `CLAUDE.md:70`: còn `ref-notes.md` cho tu-van-hiem-muon, nay ở `knowledge/ref-notes.md` (thêm `AGENTS.md`).
- `docs/HUONG-DAN-AI.md:26`: cột kit ghi `ref-notes.md`, đổi thành `knowledge/ref-notes.md` (thêm `AGENTS.md`).
- `skills/tu-van-hiem-muon/memory/y-nguoi-dung.md` có `../NGUOI-DAN.md` (lịch sử, không sửa): đường dẫn nay là `../knowledge/NGUOI-DAN.md`.
- `skills/HUONG-DAN-KET-HOP.md` chưa kiểm có nhắc `scripts/` của skill hiếm muộn hay không (ngoài phạm vi).

## Chưa kiểm
- Chưa chạy `hiem_muon.py` thật (cần ffmpeg, whisper, Flow); chỉ biên dịch và import.
- `memory/` giữ nguyên, đường dẫn cũ trong nhật ký là lịch sử.
- Đã đọc lại tay các file mới; chưa chạy kiểm tra tự động toàn repo ngoài phạm vi.
