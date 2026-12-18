// English and Swahili strings. Swahili is MVP quality: have a supervisor who
// speaks shop-floor Swahili review it before the pilot.
const STR = {
  en: {
    app: 'LineBalance Lite',
    nav_scan: 'Scan', nav_board: 'Line board', nav_balance: 'Rebalance', nav_report: 'Day report',
    nav_tickets: 'Tickets', nav_paper: 'Paper entry', nav_setup: 'Setup',
    online: 'Online', offline: 'Offline, saving on tablet', pending: '{n} waiting to sync', synced: 'All synced', local: 'Tablet only (no server set)',
    // scan
    scan_who: 'Who is working?', scan_badge: 'Scan the operator badge, or tap a station',
    scan_for: 'Scanning for', scan_change: 'Change operator', scan_coupon: 'Now scan bundle coupons',
    scan_camera_off: 'Camera is off', scan_camera_on: 'Start camera', scan_stop: 'Stop camera',
    scan_type: 'Type or use a hand scanner', scan_add: 'Add',
    scan_ok: '+{qty} {op}', scan_dupe: 'Already scanned at {time} (Station {station})', scan_bad: 'Not a LineBalance code',
    scan_wrong_op: 'Note: {name} is set to {op} in the layout', scan_today: 'Today at this station',
    scan_no_camera: 'No camera found. Use a hand scanner or type the code.',
    // board
    board_hour: 'Hour', board_now: 'now', board_pace: 'Line pace', board_target: 'Target', board_eff: 'Line efficiency',
    board_balance: 'Balance', board_bottleneck: 'Bottleneck', board_pcs_hr: 'pcs/hr', board_of: 'of',
    flag_ok: 'On target', flag_watch: 'Watch', flag_slow: 'Slow', flag_bottleneck: 'Bottleneck', flag_idle: 'Idle', flag_assist: 'Helping',
    idle_no_scan: 'no scan {m} min', idle_starved: 'waiting for work',
    board_tv: 'Big screen',
    // balance
    bal_title: 'Rebalance for the next hour', bal_based: 'Based on the last 60 minutes ({from} to {to})',
    bal_limit: '{op} is limiting the line at {cap} pcs/hr', bal_none: 'No move would raise output right now. The line is balanced for its people.',
    bal_assist: 'Move {name} (Station {from}, helper) to Station {to} to {task}',
    bal_move: 'Move {name} from Station {from} ({fromOp}) to {toOp}',
    bal_split: '{name} (Station {from}) spends about {share}% of each hour on {toOp}, at the spare machine',
    bal_check: 'Check Station {from}: {name} is at {now}% of normal pace with work waiting. Machine, thread or quality problem?',
    bal_gain: 'Expected +{gain} pcs/hr', bal_eff: 'line efficiency {a}% to {b}%', bal_next: 'then {op} becomes the limit',
    bal_spare: 'Uses the spare {m} machine', bal_apply: 'Do this move', bal_done: 'Done', bal_skip: 'Skip',
    bal_applied: 'Move saved. The board will show the change from the next scan.', bal_moves_today: 'Moves today',
    bal_why: 'Why', bal_cap: 'Capacity per operation (pcs/hr)', bal_cap_help: 'Bars: what each operation can make with its people now. Dashed line: line target.',
    rep_out: 'output', rep_code_note: 'code under each hour = that hour\'s bottleneck',
    // report
    rep_title: 'Day report', rep_output: 'Pieces finished', rep_target: 'Target', rep_eff: 'Line efficiency',
    rep_lost: 'Time lost', rep_top: 'Top 3 bottlenecks', rep_hours: 'Output per hour', rep_ops: 'Where time was lost',
    rep_idle: 'idle', rep_slow: 'slow work or short waits', rep_min: 'min', rep_hrs: 'h',
    rep_share_img: 'Share as image (WhatsApp)', rep_pdf: 'Save as PDF', rep_was_limit: 'limit for {h} h, about {p} pieces short',
    rep_balance: 'Layout balance', rep_ops_people: 'operators', rep_so_far: 'so far', rep_operators: 'Operators',
    // tickets
    tix_title: 'Make bundle tickets', tix_style: 'Style', tix_cut: 'Cut number', tix_colour: 'Colour', tix_sizes: 'Pieces per size',
    tix_bundle: 'Pieces per bundle', tix_make: 'Make tickets', tix_print: 'Print tickets', tix_badges: 'Print operator badges',
    tix_made: '{n} bundles, {c} coupons ready', tix_total: 'Total pieces',
    // paper
    pap_title: 'Paper entry', pap_help: 'Copy each line from the paper sheet. Tap the station, check the operation, set pieces and hour.',
    pap_station: 'Station', pap_op: 'Operation', pap_qty: 'Pieces', pap_hour: 'Hour', pap_save: 'Save line', pap_saved: 'Saved',
    pap_recent: 'Entered today',
    // setup
    set_title: 'Line setup', set_line: 'Line', set_shift: 'Shift starts', set_plan: 'Plan efficiency',
    set_layout: 'Who sits where', set_demo: 'Load demo shift', set_demo_help: 'Fills today with a simulated shift of the 20-operator polo line, so you can try every screen.',
    set_end: 'Jump to end of shift', set_live: 'Back to real time', set_reset: 'Clear all data on this tablet', set_reset_q: 'Clear all scans and tickets on this tablet?',
    set_demo_on: 'Demo shift loaded', set_lang: 'Language',
    // misc
    station: 'Station', pcs: 'pcs', cancel: 'Cancel', close: 'Close', undo: 'Undo',
  },
  sw: {
    app: 'LineBalance Lite',
    nav_scan: 'Skani', nav_board: 'Ubao wa laini', nav_balance: 'Sawazisha', nav_report: 'Ripoti ya siku',
    nav_tickets: 'Tiketi', nav_paper: 'Ingiza karatasi', nav_setup: 'Mipangilio',
    online: 'Mtandaoni', offline: 'Nje ya mtandao, inahifadhi kwenye tablet', pending: '{n} zinasubiri kutumwa', synced: 'Zote zimetumwa', local: 'Tablet tu (hakuna seva)',
    scan_who: 'Nani anafanya kazi?', scan_badge: 'Skani beji ya mshonaji, au gusa kituo',
    scan_for: 'Unaskani kwa', scan_change: 'Badilisha mshonaji', scan_coupon: 'Sasa skani kuponi za bando',
    scan_camera_off: 'Kamera imezimwa', scan_camera_on: 'Washa kamera', scan_stop: 'Zima kamera',
    scan_type: 'Andika au tumia skana ya mkono', scan_add: 'Ongeza',
    scan_ok: '+{qty} {op}', scan_dupe: 'Ilishaskaniwa saa {time} (Kituo {station})', scan_bad: 'Hii si msimbo wa LineBalance',
    scan_wrong_op: 'Kumbuka: {name} amepangwa {op}', scan_today: 'Leo kwenye kituo hiki',
    scan_no_camera: 'Hakuna kamera. Tumia skana ya mkono au andika msimbo.',
    board_hour: 'Saa', board_now: 'sasa', board_pace: 'Kasi ya laini', board_target: 'Lengo', board_eff: 'Ufanisi wa laini',
    board_balance: 'Mizani', board_bottleneck: 'Kizuizi', board_pcs_hr: 'vipande/saa', board_of: 'kati ya',
    flag_ok: 'Iko sawa', flag_watch: 'Angalia', flag_slow: 'Polepole', flag_bottleneck: 'Kizuizi', flag_idle: 'Bila kazi', flag_assist: 'Anasaidia',
    idle_no_scan: 'hakuna skani dak {m}', idle_starved: 'anasubiri kazi',
    board_tv: 'Skrini kubwa',
    bal_title: 'Sawazisha kwa saa ijayo', bal_based: 'Kulingana na dakika 60 zilizopita ({from} hadi {to})',
    bal_limit: '{op} inazuia laini kwa vipande {cap}/saa', bal_none: 'Hakuna mabadiliko yatakayoongeza uzalishaji sasa. Laini iko sawa kwa watu waliopo.',
    bal_assist: 'Hamisha {name} (Kituo {from}, msaidizi) kwenda Kituo {to} ili {task}',
    bal_move: 'Hamisha {name} kutoka Kituo {from} ({fromOp}) kwenda {toOp}',
    bal_split: '{name} (Kituo {from}) atumie karibu {share}% ya kila saa kwenye {toOp}, kwa mashine ya ziada',
    bal_check: 'Kagua Kituo {from}: {name} yuko {now}% ya kasi ya kawaida na kazi inasubiri. Tatizo la mashine, uzi au ubora?',
    bal_gain: 'Inatarajiwa +{gain} vipande/saa', bal_eff: 'ufanisi {a}% hadi {b}%', bal_next: 'kisha {op} itakuwa kizuizi',
    bal_spare: 'Inatumia mashine ya ziada ya {m}', bal_apply: 'Fanya hivi', bal_done: 'Imefanyika', bal_skip: 'Ruka',
    bal_applied: 'Mabadiliko yamehifadhiwa. Ubao utaonyesha kuanzia skani ijayo.', bal_moves_today: 'Mabadiliko ya leo',
    bal_why: 'Kwa nini', bal_cap: 'Uwezo wa kila kazi (vipande/saa)', bal_cap_help: 'Mistari: kila kazi inaweza kutengeneza kiasi gani na watu waliopo. Mstari wa vitone: lengo la laini.',
    rep_out: 'uzalishaji', rep_code_note: 'msimbo chini ya kila saa = kizuizi cha saa hiyo',
    rep_title: 'Ripoti ya siku', rep_output: 'Vipande vilivyokamilika', rep_target: 'Lengo', rep_eff: 'Ufanisi wa laini',
    rep_lost: 'Muda uliopotea', rep_top: 'Vizuizi 3 vikuu', rep_hours: 'Uzalishaji kwa saa', rep_ops: 'Muda ulipotea wapi',
    rep_idle: 'bila kazi', rep_slow: 'kazi ya polepole au kusubiri kidogo', rep_min: 'dak', rep_hrs: 'saa',
    rep_share_img: 'Tuma kama picha (WhatsApp)', rep_pdf: 'Hifadhi kama PDF', rep_was_limit: 'kizuizi kwa saa {h}, karibu vipande {p} pungufu',
    rep_balance: 'Mizani ya mpangilio', rep_ops_people: 'washonaji', rep_so_far: 'hadi sasa', rep_operators: 'Washonaji',
    tix_title: 'Tengeneza tiketi za bando', tix_style: 'Mtindo', tix_cut: 'Namba ya ukataji', tix_colour: 'Rangi', tix_sizes: 'Vipande kwa saizi',
    tix_bundle: 'Vipande kwa bando', tix_make: 'Tengeneza tiketi', tix_print: 'Chapisha tiketi', tix_badges: 'Chapisha beji za washonaji',
    tix_made: 'Bando {n}, kuponi {c} tayari', tix_total: 'Jumla ya vipande',
    pap_title: 'Ingiza karatasi', pap_help: 'Nakili kila mstari wa karatasi. Gusa kituo, hakikisha kazi, weka vipande na saa.',
    pap_station: 'Kituo', pap_op: 'Kazi', pap_qty: 'Vipande', pap_hour: 'Saa', pap_save: 'Hifadhi mstari', pap_saved: 'Imehifadhiwa',
    pap_recent: 'Vilivyoingizwa leo',
    set_title: 'Mipangilio ya laini', set_line: 'Laini', set_shift: 'Zamu inaanza', set_plan: 'Ufanisi wa mpango',
    set_layout: 'Nani yuko wapi', set_demo: 'Pakia zamu ya mfano', set_demo_help: 'Inajaza leo na zamu ya mfano ya laini ya washonaji 20 wa polo, ili ujaribu kila skrini.',
    set_end: 'Ruka hadi mwisho wa zamu', set_live: 'Rudi kwa saa halisi', set_reset: 'Futa data yote kwenye tablet hii', set_reset_q: 'Futa skani zote na tiketi kwenye tablet hii?',
    set_demo_on: 'Zamu ya mfano imepakiwa', set_lang: 'Lugha',
    station: 'Kituo', pcs: 'vipande', cancel: 'Ghairi', close: 'Funga', undo: 'Rudisha',
  },
};

let lang = 'en';
export const setLang = (l) => { lang = STR[l] ? l : 'en'; document.documentElement.lang = lang; };
export const getLang = () => lang;
export function t(key, vars = {}) {
  const s = (STR[lang] && STR[lang][key]) ?? STR.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : `{${k}}`));
}
/** Pick the current language from a {en, sw} object. */
export const L = (o) => (o ? o[lang] || o.en : '');
