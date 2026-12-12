"""Đóng gói một skill để mang sang máy khác (chạy độc lập ngoài Full Studio).

Dùng:
  python -X utf8 tools/dong-goi-skill.py <tên-skill> [thư-mục-đích] [--zip]
  python -X utf8 tools/dong-goi-skill.py --list

Kết quả giữ nguyên bố cục để đường dẫn tương đối trong skill vẫn chạy:
  <đích>/<tên-skill>/
    skills/<tên-skill>/        bản sao skill (không kèm output/, __pycache__)
    assets/<x>/                chỉ những phần skill khai trong skill.json → "assets_chung"
    .claude/skills/<lối-vào>/  SKILL.md lối vào (nếu có), để Claude Code tự kích hoạt
    README.md                  hướng dẫn ngắn
Mặc định <đích> = dist/ ở thư mục gốc Full Studio (đã gitignore).
"""
import json, os, shutil, sys, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKILLS = os.path.join(ROOT, 'skills')
# tên trong assets_chung -> thư mục trong assets/
ASSET_DIRS = {'sfx': 'sfx', 'ae-lib': 'ae-lib', 'standards': 'standards', 'music': 'music'}
SKIP = shutil.ignore_patterns('output', '__pycache__', '*.pyc', '.DS_Store', 'node_modules')


def load(name):
    p = os.path.join(SKILLS, name, 'skill.json')
    if not os.path.exists(p): sys.exit(f'Không thấy {p}. Xem danh sách: --list')
    return json.load(open(p, encoding='utf-8'))


def main(argv):
    if not argv or argv[0] in ('-h', '--help'): print(__doc__); return
    if argv[0] == '--list':
        for n in sorted(os.listdir(SKILLS)):
            p = os.path.join(SKILLS, n, 'skill.json')
            if os.path.exists(p):
                d = json.load(open(p, encoding='utf-8')); print(f"{n:24} {d.get('phien_ban', ''):8} assets: {', '.join(d.get('assets_chung') or []) or '-'}")
        return
    name = argv[0]; want_zip = '--zip' in argv
    rest = [a for a in argv[1:] if a != '--zip']
    meta = load(name)
    dest = os.path.join(os.path.abspath(rest[0]) if rest else os.path.join(ROOT, 'dist'), name)
    if os.path.exists(dest): sys.exit(f'{dest} đã có. Xóa hoặc chọn thư mục đích khác.')

    shutil.copytree(os.path.join(SKILLS, name), os.path.join(dest, 'skills', name), ignore=SKIP)
    used = []
    for a in meta.get('assets_chung') or []:
        sub = ASSET_DIRS.get(a)
        src = os.path.join(ROOT, 'assets', sub or a)
        if not sub or not os.path.isdir(src): print(f'  bỏ qua assets "{a}": không có {src}'); continue
        shutil.copytree(src, os.path.join(dest, 'assets', sub), ignore=SKIP); used.append(sub)
    entry = meta.get('loi_vao')
    if entry and os.path.exists(os.path.join(ROOT, entry)):
        os.makedirs(os.path.join(dest, os.path.dirname(entry)), exist_ok=True)
        shutil.copy2(os.path.join(ROOT, entry), os.path.join(dest, entry))

    open(os.path.join(dest, 'README.md'), 'w', encoding='utf-8').write(
        f"# {meta.get('ten', name)} ({meta.get('phien_ban', '')})\n\n{meta.get('mo_ta', '')}\n\n"
        f"Đóng gói từ Full Studio ngày {datetime.date.today()}. Mở Claude Code tại thư mục này rồi đọc "
        f"`skills/{name}/PHONG-CACH.md` → `memory/` → `AGENTS.md`.\n"
        f"Tài nguyên dùng chung kèm theo: {', '.join('assets/' + u for u in used) or 'không có'}.\n"
        f"Công cụ cần cài: {', '.join(meta.get('cong_cu') or []) or 'không ghi'}.\n"
        f"Video làm ra ghi vào `output/<slug>/` (hoặc đặt biến môi trường PROJECTS_ROOT).\n")
    print(f'Đã đóng gói {name} → {dest}')
    if want_zip:
        z = shutil.make_archive(dest, 'zip', os.path.dirname(dest), name); print(f'Zip: {z}')


if __name__ == '__main__':
    main(sys.argv[1:])
