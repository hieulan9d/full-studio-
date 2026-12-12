"""Đường dẫn dùng chung cho canvas-tools: thư mục dự án và series Đạo lý.

Dự án nằm ở <Full Studio>/projects/ (đặt khác bằng biến môi trường VF_PROJECTS).
Mỗi tập Đạo lý: projects/dao-ly/<YYYY-MM-DD>_tapNN/ ; kịch bản chưa làm: projects/dao-ly/_kich-ban/tapNN.md
"""
import datetime, glob, os

EDIT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STUDIO = os.path.dirname(os.path.dirname(EDIT))  # <Full Studio> (edit/ nằm ở apps/edit)
PROJECTS = os.environ.get('VF_PROJECTS') or os.path.join(STUDIO, 'projects')
SERIES = os.path.join(PROJECTS, 'dao-ly')
KICH_BAN = os.path.join(SERIES, '_kich-ban')


def ep_dir(n, create=False):
    """Thư mục tập n (tapNN). create=True: chưa có thì trả đường dẫn mới mang ngày hôm nay."""
    hits = sorted(glob.glob(os.path.join(SERIES, f'*_tap{int(n):02d}')))
    if hits: return hits[-1].replace('\\', '/')
    if create: return os.path.join(SERIES, f'{datetime.date.today()}_tap{int(n):02d}').replace('\\', '/')
    raise SystemExit(f'Không thấy thư mục tập {n} trong {SERIES}')
