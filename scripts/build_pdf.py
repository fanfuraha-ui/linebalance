"""Builds LineBalance-Lite-MVP.pdf: architecture, schema, screens, the code
path from scan to dashboard, the rebalance rules, the one-week paper study
and the manager dashboard.
Usage: node scripts/figs.mjs > /tmp/figs.json && python3 scripts/build_pdf.py /tmp/figs.json [out.pdf]
Needs reportlab and Pillow; screenshots come from tests/e2e.browser.mjs.
"""
import io
import json
import math
import os
import sys

from PIL import Image
from reportlab.graphics.shapes import Drawing, Line, Polygon, Rect, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (Image as RLImage, KeepTogether, PageBreak, Paragraph, Preformatted,
                                SimpleDocTemplate, Spacer, Table, TableStyle, CondPageBreak)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIGS = json.load(open(sys.argv[1]))
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'LineBalance-Lite-MVP.pdf')
SHOTS = os.path.join(ROOT, 'docs', 'screenshots')

FD = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('Sans', FD + 'DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('Sans-B', FD + 'DejaVuSans-Bold.ttf'))
pdfmetrics.registerFont(TTFont('Mono', FD + 'DejaVuSansMono.ttf'))
registerFontFamily('Sans', normal='Sans', bold='Sans-B', italic='Sans', boldItalic='Sans-B')

INK = colors.HexColor('#1b1d1f')
THREAD = colors.HexColor('#f2b705')
TINT = colors.HexColor('#fff4cc')
GREY = colors.HexColor('#5d6166')
LIGHT = colors.HexColor('#f0eee6')
LINE = colors.HexColor('#d9d6cc')
RED = colors.HexColor('#dc3c3d')
REDBG = colors.HexColor('#fde3e1')
GREEN = colors.HexColor('#0aac23')

S = {
    'title': ParagraphStyle('title', fontName='Sans-B', fontSize=27, leading=32, textColor=INK, spaceAfter=6),
    'sub': ParagraphStyle('sub', fontName='Sans', fontSize=12.5, leading=18, textColor=GREY, spaceAfter=14),
    'h1': ParagraphStyle('h1', fontName='Sans-B', fontSize=18, leading=23, textColor=INK, spaceBefore=2, spaceAfter=8),
    'h2': ParagraphStyle('h2', fontName='Sans-B', fontSize=12.5, leading=17, textColor=INK, spaceBefore=10, spaceAfter=4),
    'p': ParagraphStyle('p', fontName='Sans', fontSize=9.6, leading=14, textColor=INK, spaceAfter=6),
    'small': ParagraphStyle('small', fontName='Sans', fontSize=8.2, leading=11, textColor=GREY),
    'cap': ParagraphStyle('cap', fontName='Sans', fontSize=8.2, leading=11, textColor=GREY, spaceBefore=3, spaceAfter=10),
    'cell': ParagraphStyle('cell', fontName='Sans', fontSize=8.3, leading=11, textColor=INK),
    'cellb': ParagraphStyle('cellb', fontName='Sans-B', fontSize=8.3, leading=11, textColor=INK),
    'analogy': ParagraphStyle('analogy', fontName='Sans', fontSize=9.4, leading=13.5, backColor=TINT, borderPadding=(6, 8, 6, 8),
                              spaceBefore=6, spaceAfter=12, leftIndent=8, rightIndent=8, textColor=INK),
    'formula': ParagraphStyle('formula', fontName='Mono', fontSize=8.4, leading=12, textColor=INK, backColor=LIGHT,
                              borderPadding=(5, 6, 5, 6), leftIndent=6, rightIndent=6, spaceBefore=3, spaceAfter=8),
    'code': ParagraphStyle('code', fontName='Mono', fontSize=7.0, leading=9.2, textColor=INK),
    'bullet': ParagraphStyle('bullet', fontName='Sans', fontSize=9.6, leading=14, textColor=INK, leftIndent=12, bulletIndent=2, spaceAfter=2),
}


def P(text, style='p'):
    return Paragraph(text, S[style])


def bullets(items):
    return [Paragraph(i, S['bullet'], bulletText='•') for i in items]


def analogy(text):
    return Paragraph(f'<b>Analogy.</b> {text}', S['analogy'])


def formula(text):
    return Paragraph(text, S['formula'])


def code(text):
    t = Table([[Preformatted(text.strip('\n'), S['code'])]], colWidths=[174 * mm])
    t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), LIGHT), ('LEFTPADDING', (0, 0), (-1, -1), 7),
                           ('TOPPADDING', (0, 0), (-1, -1), 6), ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
                           ('LINEBEFORE', (0, 0), (0, -1), 3, THREAD)]))
    return t


def table(rows, widths, header=True, zebra=True, hl_rows=()):
    data = [[c if not isinstance(c, str) else Paragraph(c, S['cellb' if (header and r == 0) else 'cell']) for c in row]
            for r, row in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1 if header else 0)
    st = [('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LINEBELOW', (0, 0), (-1, -1), 0.4, LINE),
          ('TOPPADDING', (0, 0), (-1, -1), 3.5), ('BOTTOMPADDING', (0, 0), (-1, -1), 3.5),
          ('LEFTPADDING', (0, 0), (-1, -1), 5), ('RIGHTPADDING', (0, 0), (-1, -1), 5)]
    if header:
        st.append(('LINEBELOW', (0, 0), (-1, 0), 1.4, INK))
    if zebra:
        st += [('BACKGROUND', (0, r), (-1, r), LIGHT) for r in range(1 if header else 0, len(rows)) if r % 2 == 0]
    st += [('BACKGROUND', (0, r), (-1, r), REDBG) for r in hl_rows]
    t.setStyle(TableStyle(st))
    return t


def shot(name, width, crop=None):
    im = Image.open(os.path.join(SHOTS, name)).convert('RGB')
    if crop:
        im = im.crop(crop)
    w = 1100 if width > 120 * mm else 760
    im = im.resize((w, int(w * im.height / im.width)))
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=80)
    buf.seek(0)
    img = RLImage(buf, width=width, height=width * im.height / im.width)
    t = Table([[img]], colWidths=[width])
    t.setStyle(TableStyle([('BOX', (0, 0), (-1, -1), 0.6, LINE), ('LEFTPADDING', (0, 0), (-1, -1), 0),
                           ('RIGHTPADDING', (0, 0), (-1, -1), 0), ('TOPPADDING', (0, 0), (-1, -1), 0), ('BOTTOMPADDING', (0, 0), (-1, -1), 0)]))
    return t


# ---------------------------------------------------------------- diagrams
def box(d, x, y, w, h, title, lines=(), fill=colors.white, stroke=INK, tcolor=INK, size=8.4):
    d.add(Rect(x, y, w, h, rx=5, ry=5, fillColor=fill, strokeColor=stroke, strokeWidth=1))
    d.add(String(x + 6, y + h - 13, title, fontName='Sans-B', fontSize=size, fillColor=tcolor))
    for i, ln in enumerate(lines):
        d.add(String(x + 6, y + h - 25.5 - i * 10, ln, fontName='Sans', fontSize=7.1, fillColor=tcolor))


def arrow(d, x1, y1, x2, y2, label='', both=False, lx=None, ly=None, color=INK, dash=None):
    d.add(Line(x1, y1, x2, y2, strokeColor=color, strokeWidth=1, strokeDashArray=dash))

    def head(xa, ya, xb, yb):
        a = math.atan2(yb - ya, xb - xa)
        s = 5
        d.add(Polygon([xb, yb, xb - s * math.cos(a - 0.45), yb - s * math.sin(a - 0.45),
                       xb - s * math.cos(a + 0.45), yb - s * math.sin(a + 0.45)], fillColor=color, strokeColor=color))
    head(x1, y1, x2, y2)
    if both:
        head(x2, y2, x1, y1)
    if label:
        d.add(String(lx if lx is not None else (x1 + x2) / 2 + 3, ly if ly is not None else (y1 + y2) / 2 + 3, label,
                     fontName='Sans', fontSize=6.8, fillColor=GREY))


def architecture_diagram():
    d = Drawing(500, 330)
    # floor
    d.add(Rect(0, 70, 230, 255, rx=8, ry=8, fillColor=LIGHT, strokeColor=INK))
    d.add(String(8, 310, 'Sewing floor: Android tablet (PWA)', fontName='Sans-B', fontSize=9.5, fillColor=INK))
    box(d, 10, 250, 210, 50, 'Screens (app.js)', ['Scan · Line board · Rebalance · Day report', 'Paper entry · Tickets · Setup · EN/SW'], fill=TINT)
    box(d, 10, 194, 100, 50, 'Scanner', ['camera, jsQR fallback,', 'or a hand scanner'])
    box(d, 120, 194, 100, 50, 'Engine (engine.js)', ['efficiency maths,', 'bottleneck, rules'], fill=TINT)
    box(d, 10, 138, 100, 50, 'IndexedDB', ['scans, bundles, layout,', 'moves (store.js)'])
    box(d, 120, 138, 100, 50, 'Outbox + sync', ['batched upserts by', 'tablet UUID (sync.js)'])
    box(d, 10, 80, 210, 50, 'Service worker (sw.js)', ['app opens and works with no network;', 'print + PNG report made on the tablet'])
    # backend
    d.add(Rect(290, 70, 210, 255, rx=8, ry=8, fillColor=LIGHT, strokeColor=INK))
    d.add(String(298, 310, 'Backend: Supabase', fontName='Sans-B', fontSize=9.5, fillColor=INK))
    box(d, 300, 250, 190, 50, 'Auth', ['anonymous sign-in per tablet', 'join_factory(code) → member'])
    box(d, 300, 194, 190, 50, 'Postgres + REST', ['factories, lines, styles, operations,', 'operators, bundles, scan_events, moves'])
    box(d, 300, 138, 190, 50, 'Row-level security', ['each tablet sees one factory;', 'scans append-only'])
    box(d, 300, 80, 190, 50, 'Views', ['v_operator_hour, v_line_day,', 'v_line_operations'])
    arrow(d, 220, 163, 300, 219, both=True)
    d.add(String(232, 172, 'push scans', fontName='Sans', fontSize=6.8, fillColor=GREY))
    d.add(String(232, 163, 'pull layout', fontName='Sans', fontSize=6.8, fillColor=GREY))
    # people
    box(d, 0, 4, 140, 46, 'Line supervisor', ['scans coupons, applies moves'], fill=TINT)
    box(d, 160, 4, 150, 46, 'Production manager', ['board on wall, day report'])
    box(d, 330, 4, 170, 46, 'WhatsApp group / printer', ['PNG report, PDF, tickets'])
    arrow(d, 70, 50, 70, 80)
    arrow(d, 235, 50, 180, 80)
    arrow(d, 330, 27, 310, 27)
    return d


def schema_diagram():
    d = Drawing(500, 300)

    def ent(x, y, name, cols, w=112, fill=colors.white):
        h = 20 + 10 * len(cols)
        d.add(Rect(x, y, w, h, rx=4, ry=4, fillColor=fill, strokeColor=INK))
        d.add(Rect(x, y + h - 15, w, 15, rx=4, ry=4, fillColor=INK, strokeColor=INK))
        d.add(String(x + 5, y + h - 11, name, fontName='Sans-B', fontSize=8, fillColor=colors.white))
        for i, c in enumerate(cols):
            d.add(String(x + 5, y + h - 26 - i * 10, c, fontName='Mono' if i == 0 else 'Sans', fontSize=6.7, fillColor=INK))
        return (x, y, w, h)
    ent(0, 236, 'factories', ['id', 'name, county', 'join_code'])
    ent(0, 150, 'factory_members', ['factory_id, user_id', 'role: supervisor |', 'manager | admin'])
    ent(130, 216, 'lines', ['id', 'factory_id', 'shift_start, minutes', 'plan_efficiency', 'spare_machines', 'current_style_id'])
    ent(260, 236, 'styles', ['id', 'factory_id, code', 'name, colours'])
    ent(390, 186, 'operations', ['id', 'style_id, seq, code', 'machine_type', 'sam, helper_offload', 'after_codes[]', 'name_en, name_sw'], w=110)
    ent(130, 110, 'operators', ['id', 'line_id, code, station', 'skills {SNLS:0.8}', 'operation_id (seat)'])
    ent(260, 110, 'bundles', ['id', 'bundle_key (unique)', 'cut, size, colour, qty'])
    ent(260, 6, 'scan_events', ['id (tablet UUID)', 'operator_id, operation_id', 'coupon_key (unique)', 'qty, scanned_at', 'source: scan|paper|demo'], w=122, fill=TINT)
    ent(400, 40, 'rebalance_moves', ['id', 'operator_id, kind', 'from/to operation', 'expected_gain_pph', 'status, decided_at'], w=100)
    ent(0, 40, 'views', ['v_operator_hour', 'v_line_day', 'v_line_operations'])
    for (x1, y1, x2, y2) in [(56, 236, 56, 196), (112, 255, 130, 255), (372, 260, 390, 240),
                             (186, 216, 186, 160), (242, 250, 260, 250), (242, 135, 260, 135), (186, 110, 300, 64),
                             (440, 186, 382, 50), (300, 110, 300, 64), (242, 125, 400, 80)]:
        arrow(d, x1, y1, x2, y2, color=GREY)
    return d


def flow_diagram():
    d = Drawing(500, 210)

    def node(x, y, t, fill=colors.white, w=92):
        d.add(Rect(x, y, w, 32, rx=6, ry=6, fillColor=fill, strokeColor=INK))
        parts = t.split('\n')
        for i, part in enumerate(parts):
            d.add(String(x + w / 2, y + 19 - i * 10 + (5 if len(parts) == 1 else 0) - 3, part, fontName='Sans-B', fontSize=7.4, fillColor=INK, textAnchor='middle'))
    node(0, 170, '1 Setup\nlayout, plan eff.')
    node(102, 170, '2 Tickets\nprint coupons', TINT)
    node(204, 170, '3 Badges\nprint operator QR')
    node(306, 170, '4 Scan\nbadge → coupons', TINT)
    node(408, 170, '4b Paper entry\n(no scanner)')
    node(306, 95, '5 Line board\nlive, per hour', TINT)
    node(204, 95, '6 Rebalance\nrules, apply', TINT)
    node(102, 95, '7 Board updates\nnext scans')
    node(306, 20, '8 Day report\nlost time, top 3', TINT)
    node(204, 20, '9 WhatsApp PNG\nor PDF')
    node(408, 95, 'Big screen\nwall tablet / TV')
    arrow(d, 92, 186, 102, 186)
    arrow(d, 194, 186, 204, 186)
    arrow(d, 296, 186, 306, 186)
    arrow(d, 352, 170, 352, 127)
    arrow(d, 454, 170, 398, 127, 'or', lx=430, ly=150)
    arrow(d, 306, 111, 296, 111)
    arrow(d, 204, 111, 194, 111)
    arrow(d, 148, 127, 330, 170, 'every hour', lx=210, ly=150, dash=(2, 2))
    arrow(d, 398, 111, 408, 111)
    arrow(d, 352, 95, 352, 52, 'end of shift', lx=356, ly=70)
    arrow(d, 306, 36, 296, 36)
    return d


# ---------------------------------------------------------------- content
F = FIGS
ops = F['ops']
rep = F['rep']
sug = F['sug']
story = []

story += [Spacer(1, 10 * mm), P('LineBalance Lite', 'title'),
          P('A tablet app that tracks sewing-line output bundle by bundle and tells the supervisor, every hour, '
            'which move would lift the line most. MVP design and build report for mid-size garment factories in Kenya.', 'sub')]
story.append(table([
    ['Deliverable', 'Where', 'Status'],
    ['1 Architecture overview', 'Section 1', 'Done'],
    ['2 Database schema', 'Section 2, supabase/migrations/001_schema.sql', 'Done; ran on Postgres 16 with RLS checks'],
    ['3 Screen-by-screen UI flow', 'Section 3', 'Done; every screen captured from the working app'],
    ['4 Working code: scan to dashboard, rebalance logic', 'Sections 4–5, app/js/', 'Done; 14 unit tests and a 15-step browser test pass'],
    ['5 One-week paper study + manager dashboard', 'Sections 6–7', 'Done; dashboard is the real Day report screen'],
    ['Seed data: 20-operator polo line', 'Section 8, app/js/seed.js, supabase/seed.sql', 'Done; SAM values are typical, not measured'],
], [62 * mm, 62 * mm, 50 * mm]))
story.append(Spacer(1, 8))
story.append(P('<b>What the MVP does.</b> Supervisors scan a QR coupon when an operator finishes a bundle (or type paper sheets in later). '
               'The line board turns those scans into output per operator per hour against target, coloured so a manager can read it from two metres. '
               'Every hour the rebalance screen names the operation holding the line back and offers up to three moves, each with the expected gain in pieces per hour. '
               'At the end of the shift the day report shows where time was lost and the top three bottlenecks, and shares itself as a WhatsApp image or a PDF.'))
story.append(P('<b>Choices made.</b> A PWA rather than React Native: no app-store step, installs from a link on any cheap Android tablet, and the same code runs on the office PC. '
               'Supabase rather than Firebase: the data is relational (lines → operators → scans), the reports are SQL views, and row-level security keeps each factory\'s data separate. '
               'The rebalance engine is a handful of written rules, not a model: a supervisor can check every suggestion with a calculator.'))
story.append(analogy('Think of the sewing line as pipes joined end to end. Water comes out at the speed of the narrowest pipe, '
                     'so widening any other pipe is wasted effort. The whole app exists to show which pipe is narrowest right now, '
                     'and which wide pipe can spare some width for it.'))
story.append(P('Numbers in this report come from the built-in demo shift: a simulation of the seed line, not a real factory. '
               'Section 6 is how to get real numbers.', 'small'))
story.append(PageBreak())

# 1 Architecture
story.append(P('1 · Architecture', 'h1'))
story.append(architecture_diagram())
story.append(P('Figure 1. Everything happens on the tablet first; the server is a mailbox, not a dependency.', 'cap'))
story.append(table([
    ['Part', 'What it does', 'Why this way'],
    ['PWA shell + service worker', 'Opens and runs with no network once installed.', 'Patchy Wi-Fi on the floor must never stop scanning.'],
    ['IndexedDB (store.js)', 'Holds layout, scans, tickets and moves on the tablet.', 'The board and report are computed locally in milliseconds.'],
    ['Outbox (sync.js)', 'Queues every change; pushes in batches of 200 when online; retries safely.', 'Rows carry a tablet-made UUID, and coupons a unique key, so retries and two tablets never double-count.'],
    ['Engine (engine.js)', 'Pure functions: targets, efficiency, WIP, bottleneck, rules, day report.', 'Same file runs in the tablet, in Node tests, and later in a server job.'],
    ['Scanner (scanner.js)', 'Camera via BarcodeDetector (Chrome Android), jsQR fallback; USB/Bluetooth hand scanners type into a focused box.', 'A KES 3,000 Bluetooth scanner is faster than any camera on a dusty floor.'],
    ['Supabase', 'Auth, Postgres, REST, row-level security, reporting views.', 'Free tier covers a pilot; SQL makes the 30-day analysis easy.'],
], [38 * mm, 70 * mm, 66 * mm]))
story.append(analogy('The outbox works like an M-Pesa agent who is offline for an hour: transactions are written in the book as they happen and '
                     'sent when the line comes back. Each one has its own reference number, so sending twice changes nothing.'))
story.append(P('<b>Feedback on a noisy floor.</b> A scan answers three ways at once: a full-screen green tick or red cross with the result in 40-pixel text, '
               'a beep (high for OK, low buzz for a problem) and a vibration. A supervisor walking the line does not need to read the screen.'))
story.append(PageBreak())

# 2 Schema
story.append(P('2 · Database schema', 'h1'))
story.append(schema_diagram())
story.append(P('Figure 2. Tables and their main links. Full SQL in supabase/migrations/001_schema.sql.', 'cap'))
story.append(table([
    ['Table', 'Key columns', 'Notes'],
    ['factories', 'id, name, county, join_code', 'join_code is printed on the setup sheet; a tablet joins with it.'],
    ['factory_members', 'factory_id, user_id, role', 'supervisor (tablets), manager, admin.'],
    ['lines', 'shift_start, shift_minutes, plan_efficiency, idle_minutes, bundle_size, spare_machines, current_style_id', 'Plan efficiency (e.g. 0.75) sets every target.'],
    ['styles', 'code, name, colours', 'PL-100 Pique polo in the seed.'],
    ['operations', 'seq, code, machine_type, sam, helper_offload, after_codes, name_en, name_sw', 'The operation breakdown. after_codes gives the flow, so the app can tell "waiting for work" from "slow".'],
    ['operators', 'code, station, name, skills (json), operation_id', 'skills = efficiency per machine type, used to predict a move.'],
    ['bundles', 'bundle_key, cut_no, bundle_no, size, colour, qty', 'Created by the ticket generator.'],
    ['scan_events', 'id, operator_id, operation_id, coupon_key, qty, scanned_at, source', 'The fact table. unique(factory_id, coupon_key): a coupon counts once. Append-only for tablets.'],
    ['rebalance_moves', 'kind, from/to operation, expected_gain_pph, eff_before/after, status', 'Every suggestion the supervisor applied or skipped, for the 30-day review.'],
], [30 * mm, 70 * mm, 74 * mm]))
story.append(P('<b>Security.</b> Row-level security is on for every table. A tablet signs in anonymously, calls join_factory(code) once, and from then on sees only its factory. '
               'Supervisors can change who sits where (operators.operation_id) but not names or skills; scans can be added but not edited or deleted. '
               'These rules were run against a real Postgres 16 database (tests/db/rls_check.sql): an outsider sees 0 rows and cannot insert, a duplicate coupon from a second tablet is ignored, '
               'and a supervisor rename is refused. Views for managers: v_operator_hour, v_line_day (daily output, paper vs scan rows) and v_line_operations.'))
story.append(PageBreak())

# 3 Screens
story.append(P('3 · Screen-by-screen UI flow', 'h1'))
story.append(flow_diagram())
story.append(P('Figure 3. The supervisor\'s day. Yellow steps are the core loop.', 'cap'))
story.append(P('Design rules used throughout: every target is at least 56 px (most are 84–96 px); a left rail with words, not just icons; '
               'status always as colour <i>plus</i> an icon <i>plus</i> a word (so it reads for colour-blind staff and in sunlight); '
               'numbers on the board 42–64 px; no typing anywhere except an optional code box. English/Swahili switch is one tap in the top bar.'))
W = 174 * mm
story.append(KeepTogether([P('Line board (manager and supervisor)', 'h2'), shot('01-board.png', W),
                           P('Each tile: station, first name, operation, pieces this hour / target for the time elapsed, and a status word. '
                             'Red fill = the bottleneck. Grey = idle: no scan for 20 minutes, or waiting for work (the operation before it is the problem, not this person). '
                             'Hour chips go back through the shift. "Big screen" hides the rail for a wall-mounted tablet or TV.', 'cap')]))
story.append(KeepTogether([P('Scan', 'h2'), shot('08-scan-station.png', 118 * mm),
                           P('Scan the operator badge once; then every coupon counts for that operator until the next badge. '
                             'A hand scanner works with the camera off. Today\'s pieces and the last scans are on the left as a check.', 'cap')]))
story.append(KeepTogether([shot('07-scan-duplicate.png', 118 * mm),
                           P('A coupon scanned twice is refused with the time and station of the first scan, readable across the room.', 'cap')]))
story.append(KeepTogether([P('Rebalance', 'h2'), shot('04-rebalance.png', W),
                           P('The limiting operation in red, then up to three moves in plain words, each with expected gain, efficiency before and after, '
                             'and which operation becomes the limit next. "Why" shows the rule and the numbers. Right: capacity per operation against the line target.', 'cap')]))
story.append(KeepTogether([P('Paper entry and ticket generator', 'h2'), shot('10-paper.png', W),
                           P('Paper entry: tap station, check operation, choose pieces and hour, save. Four taps per line, no keyboard.', 'cap')]))
story.append(KeepTogether([shot('11-tickets.png', W),
                           P('Tickets: cut number, colour and pieces per size with +/− buttons; the app splits into bundles and prints one strip of 15 tear-off QR coupons per bundle on A4. '
                             'Operator badges print from the same screen.', 'cap')]))
story.append(KeepTogether([P('Swahili and big-screen mode', 'h2'), shot('02-board-sw.png', 120 * mm),
                           P('Every label switches; operation names have Swahili versions in the data. Swahili is MVP quality and needs a floor supervisor\'s review.', 'cap')]))
story.append(PageBreak())

# 4 Efficiency maths
story.append(P('4 · Efficiency maths', 'h1'))
story.append(P('All formulas live in app/js/engine.js with a comment above each one. SAM (standard allowed minutes) is the time a trained operator needs for one piece at normal pace, allowances included.'))
story.append(table([
    ['Measure', 'Formula', 'Demo value'],
    ['Operator target (pcs/hr)', '(60 / SAM) × plan efficiency', 'P05 collar: 60 / 0.70 × 0.75 = 64.3'],
    ['Line target (pcs/hr)', 'operators × 60 × plan efficiency / garment SAM', f"20 × 60 × 0.75 / {F['samTotal']:.2f} = {F['target']:.1f}"],
    ['Operator efficiency %', 'pieces × SAM / minutes present × 100', '"earned minutes ÷ available minutes"'],
    ['Line efficiency %', 'line output × garment SAM / (operators × minutes) × 100', f"day: {rep['eff']:.0f}%"],
    ['Line balance % (layout)', 'Σ SAM / (operators × longest station cycle) × 100; cycle = SAM / people on that operation', f"{F['bal']:.0f}% (P05 at 0.70 min is longest)"],
    ['Operation capacity', 'Σ over its sewers of (60 / effective SAM) × that sewer\'s efficiency', f"P05 ≈ {F['cap']:.0f} pcs/hr"],
    ['Work waiting (WIP)', 'opening WIP + min(pieces done by each earlier operation) − pieces done here', 'sampled every 10 min'],
    ['Time lost per operation', 'available minutes − earned minutes, split into idle and slow', f"day: {rep['lost'] / 60:.1f} h"],
], [42 * mm, 78 * mm, 54 * mm]))
story.append(P('Bottleneck and colours', 'h2'))
story += bullets([
    '<b>Bottleneck</b> = the operation with the lowest capacity, measured from the spacing between its scans over the last hour (bundle counts jump in steps of 10; spacing is steadier).',
    '<b>Waiting for work</b> (grey): in at least half of the 10-minute samples there was nothing in front of the operation beyond the bundles already in hand. '
    'For these people the app plans with their known skill, not their slow hour, because the hour was slow through no fault of theirs.',
    '<b>Idle</b> (grey): no scan for 20 minutes (configurable). <b>Slow</b> (red outline): under 70% of target with work waiting. <b>Watch</b> (amber): 70–90%. <b>On target</b> (green): 90% or more.',
    '<b>Top 3 bottlenecks</b> for the day: each hour, the bottleneck is charged with that hour\'s shortfall (target − output); the three biggest totals are listed.',
])
story.append(analogy('Efficiency % is a fuel gauge, balance % is wheel alignment. A car can have a full tank and still pull to one side: '
                     'a line can have hard-working operators and still lose a quarter of its time because one station is overloaded.'))
story.append(PageBreak())

# 5 Code
story.append(P('5 · Working code: scan to dashboard and the rebalance rules', 'h1'))
story.append(P('The scan path, simplified from app/js/app.js (handleCode). A coupon string becomes a row on the tablet, a row in the outbox, and the next board render picks it up.'))
story.append(code('''
// QR on each coupon:  LB1|C|PL-100|C12-007|P05|10   (style | cut-bundle | operation | qty)
export async function handleCode(raw) {
  const c = parseCode(raw);                       // codes.js: strict format check
  if (!c) return feedback(false, t('scan_bad'));
  if (c.type === 'badge') return setOperatorFromBadge(c);
  const p = personBy(S.currentOperatorId);        // badge scanned earlier sets who is working
  const op = opBy(c.opCode);
  const dupe = S.scans.find((s) => s.coupon_key === c.couponId);
  if (dupe) return feedback(false, t('scan_dupe', { time: hm(dupe.scanned_at) }));
  await saveScan(scanRow(p, op, { qty: c.qty, coupon: c.couponId, source: 'scan' }));
  return feedback(true, t('scan_ok', { qty: c.qty, op: L(op.name) }));   // flash + beep + vibrate
}
async function saveScan(row) {
  await store.put('scans', row);                  // IndexedDB first: works offline
  await store.enqueue('scan_events', row);        // outbox; upsert on (factory_id, coupon_key)
}
// Line board: every render (and every 30 s on a wall tablet)
const a = E.analyseWindow(ctx(), slot.from, slot.to, now());  // stations, bottleneck, lineEff
'''))
story.append(P('The rebalance rules, from engine.js (suggestMoves). Every candidate is scored by recomputing every operation\'s capacity after the move; '
               'the new line capacity is the minimum. A move that simply creates a worse bottleneck elsewhere scores zero and is dropped.'))
story.append(table([
    ['Rule', 'When it fires', 'Effect modelled'],
    ['1 Helper assist', 'Bottleneck has manual elements (helper_offload) and no helper; a helper operation has 2+ people.', 'Effective SAM − offload minutes.'],
    ['2 Skilled move', 'A machinist rated 60%+ on the bottleneck\'s machine, from an operation with 2+ sewers; a free machine exists.', '+ 60/SAM × their skill at the bottleneck; − their output at home.'],
    ['2b Split time', 'A lone machinist with lots of spare capacity (e.g. labels) and a spare machine of the right type.', 'Shares 20–50% of the hour, keeping home ≥ 115% of line pace.'],
    ['3 Check station', 'A bottleneck sewer is under 60% of their usual pace while work waits.', 'Restore to normal pace. Fix the machine before moving people.'],
], [30 * mm, 86 * mm, 58 * mm]))
story.append(code('''
const evaluate = (changes) => {
  const c = { ...caps, ...changes };            // capacity of every operation after the move
  const [limit, newLine] = Object.entries(c).reduce((a, b) => (b[1] < a[1] ? b : a));
  return { newLine, gain: newLine - oldLine, nextLimit: opBy(limit) };
};
// Rule 1: helper assist
const newSamB = effectiveSam(B.op, 1);                     // e.g. 0.70 - 0.12 = 0.58 min
const capB = B.people.reduce((s, x) => s + (60 / newSamB) * x.planEff, 0);
const capD = D.capacity - (60 / D.sam) * effOf(D, helper);
out.push({ kind: 'assist', operator: helper, from: D.op, to: B.op,
           ...evaluate({ [B.op.code]: capB, [D.op.code]: capD }) });
...
return out.filter((s) => s.gain >= 2)
          .sort((a, b) => b.gain - a.gain || rank[a.kind] - rank[b.kind]).slice(0, 3);
'''))
ex = sug[0] if sug else None
if ex:
    story.append(P(f"<b>Worked example (demo, 12:10).</b> P05 Attach collar limits the line at {F['cap']:.0f} pcs/hr. Rule 1 suggests moving "
                   f"{ex['name']} (Station {ex['st']}, helper) to mark collar centres: P05's machinist time drops from 0.70 to 0.58 min, so P05 rises to about 75 pcs/hr, "
                   f"but the line only gains <b>+{ex['gain']} pcs/hr</b> ({ex['eb']}% → {ex['ea']}% line efficiency) because {ex['next']} Close side seams becomes the limit next. "
                   "That last part matters: the app tells the supervisor where to look in the following hour."))
story.append(P('<b>Tests.</b> tests/engine.test.mjs (11 tests: formulas, WIP, idle, the stoppage case, no-empty-station and no-machine guards, day report totals and mid-day moves), '
               'tests/codes.test.mjs (3 tests, including a QR printed by the ticket code and decoded by the scanner code), and tests/e2e.browser.mjs (15 checks in Chrome on a tablet-size screen, including opening offline).', 'small'))
story.append(PageBreak())

# 6 Paper study
story.append(P('6 · One-week paper-study protocol', 'h1'))
story.append(P('Goal: before buying scanners or asking for money, prove on one real line that (a) hourly output data can be collected reliably, '
               '(b) the bottleneck the app names matches what supervisors see, and (c) acting on the suggestions lifts output. '
               'The week runs on paper and one tablet; it is the first week of the 30-day validation. Think of it as a small clinical trial: two "before" days and two "after" days on the same patient (one line, one style), '
               'with the doctor (the supervisor) still deciding every treatment.'))
story.append(P('<b>Fairness to operators.</b> Tell the line before Tuesday what is recorded and why: to find overloaded stations, not to rank people. '
               'Names stay inside the factory; the study data is not used for pay or discipline.'))
story.append(table([
    ['Day', 'What happens', 'Who', 'Output'],
    ['Mon (prep)', 'Pick one line on one style. Check the operation list and SAMs against the factory\'s own breakdown; correct seed.js. '
     'Print the hourly sheet (station, operation, pieces per hour) and operator badges. Record yesterday\'s output from the factory register as the baseline.', 'Manager, IE/work-study, researcher', 'Layout in app; baseline'],
    ['Tue', 'Baseline day. Supervisor writes pieces per station at the end of each hour. Researcher types each sheet into Paper entry within 15 minutes. No suggestions shown to the line.', 'Supervisor, researcher', 'Hourly data, no action'],
    ['Wed', 'Baseline day 2, same as Tuesday. Researcher also writes down, each hour, which station the supervisor <i>thinks</i> is the bottleneck.', 'Supervisor, researcher', 'App vs supervisor bottleneck'],
    ['Thu', 'Action day. Each hour, the researcher shows the Rebalance screen; the supervisor decides to apply or skip, and the app records the decision.', 'Supervisor decides', 'Moves applied / skipped'],
    ['Fri', 'Action day 2. Same as Thursday. At 16:30 share the Day report to the managers\' WhatsApp group.', 'Supervisor, manager', 'Day report shared'],
    ['Sat (half day)', 'Review meeting (45 min): compare Tue–Wed with Thu–Fri; walk the top-3 bottleneck list on the floor; ask the five questions below.', 'Manager, supervisors, 2 operators', 'Go / change / stop'],
], [20 * mm, 92 * mm, 32 * mm, 30 * mm]))
story.append(P('What to measure', 'h2'))
story.append(table([
    ['Measure', 'How', 'Pass mark'],
    ['Data completeness', 'Hour sheets entered / hour sheets expected (v_line_day.paper_rows)', '≥ 90% of station-hours'],
    ['Data accuracy', 'Sum of last-operation pieces vs the factory\'s packing register for the same day', 'Within ±5%'],
    ['Bottleneck agreement', 'Hours where the app\'s bottleneck = the supervisor\'s guess', 'Report it; < 50% means the app shows something new'],
    ['Suggestion uptake', 'Applied / shown (rebalance_moves.status)', '≥ 1 in 2 applied'],
    ['Output effect', 'Average pcs/hr Thu–Fri vs Tue–Wed, same style', '+5% or better; note other changes (absence, style)'],
    ['Supervisor effort', 'Minutes per hour spent on sheets (stopwatch, two samples per day)', '≤ 5 min per hour'],
], [36 * mm, 88 * mm, 50 * mm]))
story.append(P('Five questions for Saturday', 'h2'))
story += bullets([
    'Which suggestion was most useful, and which was wrong? Why was it wrong (skills, machine, quality, the person)?',
    'Was the grey "waiting for work" flag fair to the operators it marked?',
    'Would you read the board on a wall tablet during the day? From where?',
    'What would make you pay for this: fewer late orders, less overtime, or better bonus calculation?',
    'Is the Swahili on the screens how people actually speak on this floor?',
])
story.append(Spacer(1, 10))
story.append(CondPageBreak(120 * mm))

# 7 Manager dashboard
story.append(P('7 · Manager dashboard: where time was lost', 'h1'))
story.append(P('This is the working Day report screen at the end of the demo shift (after one helper move at 12:10), not a drawing. Read top to bottom: did we hit target, how much time was lost, '
               'which operation cost the most, and when.'))
story.append(shot('13-report.png', W, crop=(0, 0, 1920, 1400)))
story.append(P(f"Demo shift totals: {rep['out']} pieces against a target of {rep['target']} ({rep['eff']:.0f}% line efficiency). "
               f"Of {rep['lost'] / 60:.0f} operator-hours lost, about {rep['idle'] / 60:.0f} hours were idle gaps; the rest was work below standard pace and short waits caused by the bottleneck.", 'cap'))
story.append(table([
    ['Panel', 'What a manager learns'],
    ['Pieces / target, line efficiency', 'How far off the day was, in pieces and in %.'],
    ['Time lost (hours, of which idle)', 'Whether the loss was people waiting (balance, supply, breakdowns) or working slowly (skills, methods).'],
    ['Top 3 bottlenecks', 'Which operations to fix first, with hours as the limit and pieces lost; the place to put the next helper, training or a second machine.'],
    ['Output per hour + bottleneck code', 'When things went wrong. In the demo the 10:30 and 11:30 dips line up with the Station 13 machine stoppage on side seams.'],
    ['Where time was lost (bars)', 'Minutes lost per operation, blue = slow work or short waits, orange = idle; with each operation\'s efficiency.'],
    ['Operators table', 'Pieces and efficiency per person, including who moved where during the day.'],
], [52 * mm, 122 * mm]))
story.append(Spacer(1, 6))
img = Table([[shot('14-whatsapp-report.png', 62 * mm), P('<b>Shared to WhatsApp.</b> "Share as image" draws this 1080 × 1350 PNG on the tablet and opens the Android share sheet, so it goes to the managers\' group in two taps, '
                                                          'even with weak data. "Save as PDF" prints the full report page through Android\'s print-to-PDF.')]], colWidths=[68 * mm, 106 * mm])
img.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP')]))
story.append(img)
story.append(Spacer(1, 10))
story.append(CondPageBreak(150 * mm))

# 8 Seed data
story.append(P('8 · Seed data: Line 3, PL-100 pique polo, 20 operators', 'h1'))
rows = [['Op', 'Operation', 'Swahili', 'Machine', 'SAM', 'Helper can take', 'People']]
for o in ops:
    rows.append([o['code'], o['name'], o['sw'], o['m'], f"{o['sam']:.2f}", f"{o['off']:.2f}" if o['off'] else '–', str(o['n'])])
rows.append(['', '<b>Garment</b>', '', '', f"<b>{F['samTotal']:.2f}</b>", '', '<b>20</b>'])
story.append(table(rows, [12 * mm, 44 * mm, 52 * mm, 18 * mm, 14 * mm, 22 * mm, 12 * mm], hl_rows=[5]))
story.append(P('SNLS single-needle lockstitch, OL overlock, FL flatlock, BH buttonhole, BS button sew. Spare machines: 1 SNLS, 1 OL. '
               'Each operator has a skill rating per machine type (e.g. Grace: SNLS 82%, OL 55%). Highlighted: P05, the designed constraint.', 'cap'))
story.append(P('<b>The demo shift</b> simulates the line minute by minute (bundles of 10, each operator at their skill ±10%, no bundle starts before the operations ahead of it are done) '
               'with two built-in problems: P05 is slightly under-staffed, and Station 13 has a 45-minute machine stoppage from 10:05.'))
story.append(P('Run it, deploy it', 'h2'))
story += bullets([
    '<b>Try it now:</b> serve the app folder with any static server (python3 -m http.server --directory app) and open it in Chrome; Setup → Load demo shift.',
    '<b>Live:</b> https://fanfuraha-ui.github.io/linebalance/ (GitHub Pages; every push to main runs the tests and redeploys).',
    '<b>Backend:</b> create a Supabase project, enable anonymous sign-ins, run 001_schema.sql then seed.sql, put the URL, anon key and join code in app/js/config.js.',
    '<b>Before a real pilot:</b> replace the SAMs with the factory\'s own; have a supervisor review the Swahili; print tickets on 80 g paper and test the camera under the factory\'s lighting.',
])
story.append(P('Known limits of the MVP', 'h2'))
story += bullets([
    'One line and one style per tablet. Style changeovers mid-day and multiple lines per factory are in the schema, not yet in the screens.',
    'Managers edit names, skills and SAMs in the Supabase dashboard; there is no admin screen yet.',
    'Hourly figures move in whole bundles; small bundles (10–12) give steadier hourly numbers than 30. Skill ratings are typed in by hand for now.',
])

story.append(CondPageBreak(90 * mm))
story.append(P('Appendix · Software used', 'h1'))
story.append(table([
    ['Software', 'Used for', 'Licence / cost'],
    ['HTML, CSS, JavaScript (ES modules)', 'The whole app; no framework, no build step', 'Open standards, free'],
    ['Browser features: IndexedDB, Service Worker, Manifest, BarcodeDetector, camera, Web Audio, Vibration, Web Share, Canvas, Print', 'Offline storage, install, scanning, feedback, WhatsApp sharing, PNG and PDF reports', 'Built into Chrome, free'],
    ['qrcode-generator 1.5.2', 'QR codes on coupons and badges', 'MIT'],
    ['jsQR 1.4.0', 'Camera QR reading where Chrome\'s reader is missing', 'Apache-2.0'],
    ['Supabase (Postgres, REST, Auth)', 'Shared database, tablet sign-in, row-level security, views', 'Free tier'],
    ['PostgreSQL 16', 'Testing schema, seed and security rules', 'Open source'],
    ['Node.js 22 test runner', 'Unit tests, seed-SQL generator', 'Open source'],
    ['Playwright 1.66 + Google Chrome 158', 'End-to-end test, offline check, screenshots', 'Apache-2.0 / free'],
    ['Python 3.13, ReportLab 5.0, Pillow 13', 'This report, the status PDF, icons', 'Open source'],
    ['Git, GitHub, GitHub Actions, GitHub Pages', 'Code history, auto test and deploy, hosting', 'Free for public repos'],
    ['Claude Code (Claude Opus 5.5)', 'Design, code, tests and documents', 'Your Claude plan'],
], [58 * mm, 82 * mm, 34 * mm]))

doc = SimpleDocTemplate(OUT, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=18 * mm,
                        title='LineBalance Lite: MVP design and build', author='LineBalance Lite')


def page(c, d):
    c.saveState()
    c.setStrokeColor(THREAD)
    c.setLineWidth(2)
    c.setDash(6, 4)
    c.line(18 * mm, 12 * mm, A4[0] - 18 * mm, 12 * mm)
    c.setFont('Sans', 7.5)
    c.setFillColor(GREY)
    c.drawString(18 * mm, 7.5 * mm, 'LineBalance Lite · MVP report · December 2026')
    c.drawRightString(A4[0] - 18 * mm, 7.5 * mm, str(d.page))
    c.restoreState()


doc.build(story, onFirstPage=page, onLaterPages=page)
print('wrote', OUT)
