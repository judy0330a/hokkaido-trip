"""Excel helper for tests/v11/v11-test.js (needs openpyxl).
  python3 xl.py dump IN                 -> JSON {sheet: [rows...]}
  python3 xl.py fill IN OUT             -> fill the blank template: one new row in 行程 / 景點 / 行李清單 / 購物清單
  python3 xl.py edit IN OUT             -> change the exported file: edit the test rows by ID, add a same-name row
  python3 xl.py bad IN OUT              -> bad date, unknown ID, missing name
  python3 xl.py twice IN OUT            -> the same ID in 行程 and 景點
"""
import json, sys, openpyxl

def rows(ws):
    return [[c.value for c in r] for r in ws.iter_rows()]

def find(ws, col, text):
    hdr = [str(c.value or '') for c in ws[1]]
    ci = next(i for i, h in enumerate(hdr) if h.startswith(col))
    for r in ws.iter_rows(min_row=2):
        if str(r[ci].value or '') == text:
            return r
    raise SystemExit(f'not found: {ws.title} {col}={text}')

def col(ws, name):
    hdr = [str(c.value or '') for c in ws[1]]
    return next(i for i, h in enumerate(hdr) if h.startswith(name))

def first_blank(ws):
    n = col(ws, '名稱') if any(str(c.value or '').startswith('名稱') for c in ws[1]) else col(ws, '項目')
    for r in ws.iter_rows(min_row=2):
        if not r[n].value and str(r[0].value or '') in ('新增', ''):
            return r
    return None

def setrow(ws, r, **kv):
    for k, v in kv.items():
        r[col(ws, k)].value = v

cmd, src = sys.argv[1], sys.argv[2]
wb = openpyxl.load_workbook(src)
if cmd == 'dump':
    print(json.dumps({ws.title: rows(ws) for ws in wb.worksheets}, ensure_ascii=False, default=str))
    sys.exit(0)
out = sys.argv[3]
if cmd == 'fill':
    p, s, k, b = wb['行程'], wb['景點'], wb['行李清單'], wb['購物清單']
    setrow(p, first_blank(p), 操作類型='新增', 日期='2026-12-20', 時間='10:30', 名稱='測試行程A 小樽藝術村', 地區='小樽', 分類='景點', 備註='v11 測試')
    setrow(s, first_blank(s), 操作類型='新增', 名稱='測試景點B 二條市場', 地區='札幌', 分類='美食', 備註='v11 測試')
    setrow(k, first_blank(k), 操作類型='新增', 項目='測試行李C 防水噴霧', 分類='衣物', 負責人='共用', 完成='否')
    setrow(b, first_blank(b), 操作類型='新增', 項目='測試購物D 薯條三兄弟', 分類='伴手禮', 負責人='山羊', 完成='否')
elif cmd == 'edit':
    p, s, k, b = wb['行程'], wb['景點'], wb['行李清單'], wb['購物清單']
    setrow(p, find(p, '名稱', '測試行程A 小樽藝術村'), 時間='11:15', 備註='v11 測試（已修改）')
    setrow(s, find(s, '名稱', '測試景點B 二條市場'), 名稱='測試景點B2 二條市場')
    setrow(k, find(k, '項目', '測試行李C 防水噴霧'), 完成='是')
    setrow(b, find(b, '項目', '測試購物D 薯條三兄弟'), 負責人='豬豬')
    # a new row whose name already exists → must be shown as a possible duplicate, never overwrite
    k.append(['新增', '測試行李C 防水噴霧', '衣物', '共用', '否', None])
elif cmd == 'bad':
    p, k = wb['行程'], wb['行李清單']
    p.append(['新增', '2026-13-40', '10:00', '日期錯誤的行程', '小樽', '景點', None, None, None, None, None])
    p.append(['修改', None, None, '不存在的識別碼', None, None, None, None, None, None, 'n000000'])
    k.append(['新增', None, None, None, '是', None])
elif cmd == 'twice':
    p, s = wb['行程'], wb['景點']
    r = find(p, '名稱', '測試行程A 小樽藝術村')
    rid = r[col(p, '系統識別碼')].value
    s.append(['修改', '測試行程A 小樽藝術村', None, None, '同一個識別碼出現在兩個工作表', None, rid])
wb.save(out)
print('ok')
