"""休息日菜單的動作庫。

每個動作屬於一個「動作家族」（fam）和難度（lv 1–3）。同一個家族做滿幾次就升一級，
例如：雙腳提踵 → 單腳提踵 → 單腳離心提踵。

欄位：
- cat：類別。core 核心、glute 臀腿、calf 小腿與腳掌、balance 單腳穩定、dyn 動態活動度、
  stretch 靜態伸展、drill 跑姿技術、plyo 跳躍、cardio 恢復有氧
- est：做完整個動作（含組間休息）大約幾秒，用來湊菜單長度
- secs：要計時的動作，每一組幾秒
- easier：太難時怎麼簡化
- equip：""（徒手）、"band"（彈力帶）、"dumbbell"（啞鈴或水壺）
- floor：要躺或跪在地上（辦公室版不排）
- impact：有落地衝擊（不想跳、痠痛或重課隔天不排）
- ecc：離心負荷重（慢慢放下的動作，痠痛時不排）
- rec：低強度，可以放進恢復日菜單
"""
from __future__ import annotations

CATS = {
    "core": "核心", "glute": "臀腿", "calf": "小腿與腳掌", "balance": "單腳穩定", "dyn": "動態活動度",
    "stretch": "伸展", "drill": "跑姿技術", "plyo": "跳躍", "cardio": "恢復有氧",
}
# 菜單裡的順序：先有氧和熱身，再技術和跳躍，接著肌力，最後伸展
PHASE = {"cardio": 0, "dyn": 1, "drill": 2, "plyo": 3, "core": 4, "glute": 4, "calf": 4, "balance": 4, "stretch": 5}

EXERCISES: list[dict] = []


def X(id, fam, lv, cat, name, dose, est, cue, *, secs=None, easier=None, equip="", floor=False,
      impact=False, ecc=False, rec=False):
    EXERCISES.append({"id": id, "fam": fam, "lv": lv, "cat": cat, "name": name, "dose": dose, "est": est, "cue": cue,
                      "secs": secs, "easier": easier, "equip": equip, "floor": floor, "impact": impact, "ecc": ecc,
                      "rec": rec})


# ── 核心 ──
X("deadbug1", "deadbug", 1, "core", "死蟲式", "2 組 × 每側 8 下", 120,
  "躺著，下背貼地，對側手腳慢慢伸直再收回。下背離地就是做太遠。", easier="只動腳，手放胸前。", floor=True, rec=True)
X("deadbug2", "deadbug", 2, "core", "死蟲式停 3 秒", "3 組 × 每側 6 下", 150,
  "手腳伸到最遠時停 3 秒再收回，全程下背貼地、慢慢吐氣。", easier="改回不停頓的死蟲式。", floor=True)
X("deadbug3", "deadbug", 3, "core", "彈力帶死蟲式", "3 組 × 每側 8 下", 160,
  "雙手拉著固定在頭後方的彈力帶，手不動、只伸腳。帶子越緊越難。", easier="不用彈力帶。", floor=True, equip="band")
X("plank1", "plank", 1, "core", "棒式", "3 組 × 30 秒", 120,
  "手肘在肩膀正下方，肚臍往內收，身體一直線，不要翹屁股。", secs=30, easier="膝蓋著地。", floor=True)
X("plank2", "plank", 2, "core", "棒式輪流碰肩", "3 組 × 每側 8 下", 130,
  "高棒式（手掌撐地），一手輪流碰對側肩膀，骨盆不要左右晃。", easier="腳打開一點比較穩。", floor=True)
X("plank3", "plank", 3, "core", "棒式輪流抬腳", "3 組 × 每側 6 下", 140,
  "手肘棒式，一腳抬離地 2 秒再放下，換腳。屁股不要跟著抬高。", easier="改回一般棒式。", floor=True)
X("side1", "sideplank", 1, "core", "跪姿側棒式", "2 組 × 每側 25 秒", 130,
  "側躺、膝蓋彎曲著地，手肘撐地把髖部推高，膝蓋到頭一直線。", secs=25, floor=True)
X("side2", "sideplank", 2, "core", "側棒式", "2 組 × 每側 30 秒", 150,
  "腳伸直疊在一起，手肘撐地，髖部往上推，頭到腳一直線。", secs=30, easier="膝蓋著地。", floor=True)
X("side3", "sideplank", 3, "core", "側棒式抬腿", "2 組 × 每側 8 下", 160,
  "側棒式撐好，上面那隻腳往上抬再放下，髖部不能掉。", easier="改回一般側棒式。", floor=True)
X("birddog1", "birddog", 1, "core", "鳥狗式", "2 組 × 每側 8 下", 120,
  "四足跪姿，對側手腳伸直，停 2 秒。骨盆不要轉，像背上放了一杯水。", easier="只伸腳，手不動。", floor=True, rec=True)
X("birddog2", "birddog", 2, "core", "鳥狗式手肘碰膝", "2 組 × 每側 10 下", 140,
  "伸直後收回，手肘和膝蓋在肚子下方碰一下，再伸出去。", easier="改回伸直停 2 秒。", floor=True)
X("hollow3", "hollow", 3, "core", "空心支撐", "3 組 × 20 秒", 110,
  "躺著，下背壓地，肩膀和雙腳離地一點點，身體像一根香蕉。", secs=20, easier="膝蓋彎曲。", floor=True)
X("hollow1", "hollow", 1, "core", "仰躺抬腳收腹", "2 組 × 10 下", 100,
  "躺著膝蓋彎 90 度抬起，下背貼地，慢慢把一隻腳跟點地再收回。", easier="腳跟點地的距離近一點。", floor=True)
X("march1", "standcore", 1, "core", "站姿慢抬膝", "2 組 × 每側 10 下", 100,
  "站直，肚子微收，一腳慢慢抬到髖部高度停 2 秒。身體不要往後倒。", easier="手扶牆。", rec=True)
X("pallof2", "standcore", 2, "core", "彈力帶抗旋轉推", "2 組 × 每側 10 下", 130,
  "彈力帶固定在側邊，雙手握在胸前往前推直、停 2 秒，身體不要被帶子拉轉。", equip="band")
X("wallplank1", "wallplank", 1, "core", "推牆棒式", "3 組 × 30 秒", 120,
  "雙手推牆、手臂伸直，腳往後退到身體斜成一直線，肚子收緊。", secs=30, easier="站近牆一點，身體斜的角度小一點。", rec=True)
X("wallplank2", "wallplank", 2, "core", "推牆棒式輪流抬腳", "3 組 × 每側 8 下", 130,
  "推牆棒式撐好，一腳往後抬離地 2 秒再放下，換腳。骨盆不要晃。", easier="改回推牆棒式。")
X("seatknee1", "seatcore", 1, "core", "坐姿抬膝收腹", "2 組 × 12 下", 100,
  "坐在椅子前半，雙手抓椅子兩側，上身微微後靠，雙膝一起往胸口抬再放下。", easier="一次只抬一隻腳。")
X("crosstouch1", "crosstouch", 1, "core", "站姿對側手碰膝", "2 組 × 每側 10 下", 110,
  "站直，一腳抬膝，對側手肘往下碰膝蓋，上身微微轉，換邊。", easier="手碰大腿就好，不用碰到膝蓋。", rec=True)
X("carry2", "carry", 2, "core", "單手提重物走路", "3 趟 × 每側 30 公尺", 140,
  "一手提啞鈴或裝滿的水壺，身體站直不要歪向一邊，慢慢走。", easier="換輕一點的東西。", equip="dumbbell")

# ── 臀腿 ──
X("bridge1", "bridge", 1, "glute", "臀橋", "3 組 × 12 下", 120,
  "腳跟踩地把屁股推高，頂端夾緊臀部 1 秒，不要用腰撐。", floor=True, rec=True)
X("bridge2", "bridge", 2, "glute", "單腳臀橋", "2 組 × 每側 10 下", 140,
  "一腳抬起，另一腳推地把屁股推高，骨盆保持水平。", easier="雙腳臀橋，頂端停 3 秒。", floor=True)
X("bridge3", "bridge", 3, "glute", "肩靠椅子單腳臀推", "3 組 × 每側 10 下", 170,
  "上背靠在沙發或椅子邊，單腳推地把髖部推到和身體一直線。", easier="雙腳做。")
X("clam1", "clam", 1, "glute", "蚌殼式", "2 組 × 每側 15 下", 130,
  "側躺膝蓋彎曲，腳跟貼著，上面的膝蓋打開，骨盆不要往後倒。", floor=True, rec=True)
X("clam2", "clam", 2, "glute", "彈力帶蚌殼式", "2 組 × 每側 15 下", 140,
  "膝蓋上方套彈力帶再做蚌殼式，打開時停 1 秒。", easier="不套帶子。", floor=True, equip="band")
X("legraise1", "legraise", 1, "glute", "側躺抬腿", "2 組 × 每側 15 下", 130,
  "側躺，上面那隻腳伸直、腳尖朝前，往上抬到約 45 度。腳尖不要朝天花板。", floor=True, rec=True)
X("bandwalk2", "legraise", 2, "glute", "彈力帶側走", "3 趟 × 每邊 10 步", 120,
  "膝蓋上方套彈力帶，微蹲，往側邊踏小步。膝蓋不要往內夾。", equip="band")
X("squat1", "squat", 1, "glute", "徒手深蹲", "3 組 × 12 下", 120,
  "腳與肩同寬，屁股往後坐，膝蓋跟腳尖同方向，不要內夾。", easier="坐到椅子上再站起來。")
X("squat2", "squat", 2, "glute", "分腿蹲", "3 組 × 每側 8 下", 150,
  "前後腳站開，身體直直往下蹲到後膝快碰地，前腳膝蓋對準腳尖。", easier="下蹲淺一點、手扶牆。")
X("squat3", "squat", 3, "glute", "後腳墊高分腿蹲", "3 組 × 每側 8 下", 170,
  "後腳背放在椅子上，前腳往下蹲。身體可以微微前傾。", easier="改回分腿蹲。")
X("goblet2", "squat", 2, "glute", "啞鈴高腳杯深蹲", "3 組 × 10 下", 140,
  "雙手捧著啞鈴或水壺在胸前，蹲下時手肘在膝蓋內側。", equip="dumbbell")
X("lunge1", "lunge", 1, "glute", "後跨弓箭步", "2 組 × 每側 8 下", 130,
  "往後跨一大步，前腳膝蓋不超過腳尖太多，身體保持直立。", easier="手扶牆、跨小步一點。")
X("lunge2", "lunge", 2, "glute", "後跨弓箭步接抬膝", "2 組 × 每側 8 下", 150,
  "跨回來時後腳直接抬膝到髖部高度，單腳站穩 1 秒。", easier="改回一般後跨弓箭步。")
X("stepup1", "stepup", 1, "glute", "上台階", "2 組 × 每側 10 下", 130,
  "一腳踩上穩固的台階或矮椅，用前腳的力量站上去，後腳不要蹬地。", easier="台階低一點。")
X("stepup2", "stepup", 2, "glute", "上台階抬膝", "2 組 × 每側 10 下", 140,
  "站上去時後腳順勢抬膝，像跑步的姿勢停 1 秒再慢慢下來。", easier="改回一般上台階。")
X("hinge1", "hinge", 1, "glute", "早安式", "2 組 × 12 下", 110,
  "雙手放胸前，膝蓋微彎，屁股往後推、上身前傾，背保持平直再站回來。")
X("hinge2", "hinge", 2, "glute", "單腳硬舉", "2 組 × 每側 8 下", 150,
  "單腳站，上身前傾、後腳往後抬，身體像一個 T 字，再站回來。", easier="後腳腳尖點地。")
X("hinge3", "hinge", 3, "glute", "啞鈴單腳硬舉", "3 組 × 每側 8 下", 170,
  "對側手拿啞鈴或水壺做單腳硬舉，背打直，慢慢往下。", equip="dumbbell")
X("wallsit1", "wallsit", 1, "glute", "靠牆半蹲", "3 組 × 30 秒", 120,
  "背貼牆往下滑到膝蓋約 90 度，膝蓋對準腳尖，大腿前側用力。", secs=30, easier="蹲淺一點。")

# ── 小腿與腳掌 ──
X("calf1", "calf", 1, "calf", "雙腳提踵", "3 組 × 15 下", 110,
  "扶牆雙腳踮到最高，停 1 秒，再慢慢放下。", rec=True)
X("calf2", "calf", 2, "calf", "單腳提踵", "3 組 × 每側 12 下", 140,
  "扶牆單腳站，慢慢踮到最高再慢慢放下，放下要花 3 秒。", easier="雙腳上、單腳下。")
X("calf3", "calf", 3, "calf", "台階單腳離心提踵", "3 組 × 每側 10 下", 160,
  "前腳掌站在台階邊緣，雙腳踮起後換單腳慢慢放到腳跟低於台階。", easier="在平地做。", ecc=True)
X("soleus1", "soleus", 1, "calf", "屈膝提踵", "2 組 × 15 下", 100,
  "膝蓋微彎再踮腳，練的是小腿深層的比目魚肌，長跑後段很需要。")
X("soleus2", "soleus", 2, "calf", "單腳屈膝提踵", "3 組 × 每側 12 下", 130,
  "單腳站、膝蓋彎約 30 度，膝蓋角度不變地踮起再放下。", easier="雙腳做。")
X("tib1", "tib", 1, "calf", "靠牆勾腳尖", "2 組 × 20 下", 90,
  "背靠牆、腳跟離牆一步，腳跟不動、腳尖往上勾。練脛前肌，可以減少脛前痛。", rec=True)
X("shortfoot1", "foot", 1, "calf", "短足運動", "2 組 × 10 下", 90,
  "坐或站，腳趾放鬆，把足弓往上拱、腳掌變短，停 5 秒。腳趾不要抓地。", rec=True)
X("toeyoga1", "foot", 1, "calf", "腳趾分開練習", "2 組 × 10 下", 80,
  "只抬大拇趾、其他四趾壓地；再換成大拇趾壓地、其他四趾抬起。", rec=True)
X("alphabet1", "anklemob", 1, "calf", "腳踝寫字母", "每側 A 到 Z 一次", 90,
  "坐著把一腳抬起，用大拇趾在空中寫 26 個字母，只動腳踝。", rec=True)
X("ankle4way2", "anklemob", 2, "calf", "彈力帶腳踝四方向", "每個方向 2 組 × 12 下", 160,
  "彈力帶套在腳掌，往上勾、往下踩、往內、往外各做一輪。", equip="band")

# ── 單腳穩定 ──
X("sls1", "slstand", 1, "balance", "單腳站", "每側 2 × 30 秒", 130,
  "單腳站，膝蓋微彎，骨盆水平。站不穩就先扶牆。", secs=30, rec=True)
X("sls2", "slstand", 2, "balance", "單腳站閉眼", "每側 2 × 20 秒", 110,
  "單腳站好再閉上眼睛，旁邊要有東西可以扶。", secs=20, easier="張開眼睛做。", rec=True)
X("sls3", "slstand", 3, "balance", "軟墊上單腳站", "每側 2 × 30 秒", 130,
  "站在折起來的毛巾或枕頭上，單腳站穩，膝蓋不要往內倒。", secs=30, easier="站在硬地上。")
X("star1", "star", 1, "balance", "單腳星形觸點", "每側 2 輪", 130,
  "單腳站，另一腳輪流往前、側邊、後面輕點地再收回，站著的那腳膝蓋微彎。", easier="點的距離近一點。", rec=True)
X("star2", "star", 2, "balance", "單腳伸手觸地", "每側 2 組 × 6 下", 140,
  "單腳站，屈髖往下用對側手碰前方地面，再站直。", easier="碰椅子座位就好。")
X("runpose1", "runpose", 1, "balance", "跑者單腳平衡", "每側 2 × 20 秒", 110,
  "擺出跑步騰空的姿勢：單腳站、另一腳抬膝，雙手像跑步一樣前後擺。", secs=20, rec=True)
X("sitstand3", "runpose", 3, "balance", "單腳坐站", "2 組 × 每側 6 下", 150,
  "站在椅子前，單腳慢慢坐下再站起來，膝蓋對準腳尖。", easier="椅子高一點、手扶東西。", ecc=True)

# ── 動態活動度（熱身） ──
X("swingf1", "legswing", 1, "dyn", "前後擺腿", "每側 12 下", 70,
  "扶牆單腳站，另一腳放鬆前後擺，幅度慢慢加大，上身不要跟著晃。", rec=True)
X("swings1", "legswing2", 1, "dyn", "左右擺腿", "每側 12 下", 70,
  "面對牆扶著，一腳在身體前面左右擺，打開髖部內外側。", rec=True)
X("hipcircle1", "hipcircle", 1, "dyn", "站姿髖關節繞圈", "每側 8 圈 × 正反", 80,
  "扶牆單腳站，另一腳抬膝畫大圈，像跨過柵欄。", rec=True)
X("wgs1", "wgs", 1, "dyn", "弓步轉體伸展", "每側 5 下", 110,
  "往前跨弓箭步，同側手肘往下靠近腳踝，再把手往天花板打開、眼睛看手。", easier="後膝著地做。", rec=True)
X("catcow1", "catcow", 1, "dyn", "貓牛式", "10 次", 70,
  "四足跪姿，吸氣抬頭塌腰，吐氣拱背，配合呼吸慢慢做。", floor=True, rec=True)
X("openbook1", "openbook", 1, "dyn", "胸椎開書", "每側 8 下", 100,
  "側躺膝蓋彎曲，上面的手往後打開到另一邊，眼睛跟著手，膝蓋不要分開。", floor=True, rec=True)
X("ninety1", "ninety", 1, "dyn", "90/90 髖部轉換", "每側 6 下", 90,
  "坐地上，雙膝都彎 90 度倒向同一邊，再慢慢倒到另一邊。手可以撐後面。", floor=True, rec=True)
X("anklerock1", "anklerock", 1, "dyn", "膝蓋碰牆", "每側 10 下", 80,
  "面對牆弓步站，前腳腳跟不離地，膝蓋往前碰牆。碰得到就往後退一點。", rec=True)
X("inchworm2", "inchworm", 2, "dyn", "毛毛蟲爬", "6 下", 90,
  "站姿彎腰手掌碰地，手往前爬到棒式，再用腳走回手邊站起來。", easier="膝蓋可以彎。", floor=True)
X("armcircle1", "armcircle", 1, "dyn", "手臂繞圈加擺臂", "各 30 秒", 70,
  "先大範圍繞肩，再像跑步一樣前後擺臂，手肘約 90 度、肩膀放鬆。", rec=True)

# ── 靜態伸展（收操） ──
X("hipflex1", "hipflex", 1, "stretch", "弓步髖屈肌伸展", "每側 40 秒", 100,
  "單膝跪地，骨盆往前推，後腳那側的大腿前面會有感覺。", secs=40, floor=True, rec=True)
X("ham1", "ham", 1, "stretch", "腿後側伸展", "每側 40 秒", 100,
  "腳跟放在矮椅上，背打直，從髖部往前傾，不要彎腰。", secs=40, rec=True)
X("calfst1", "calfst", 1, "stretch", "小腿推牆伸展", "每側 40 秒 × 直膝、屈膝", 180,
  "雙手推牆，後腳伸直、腳跟踩地；再微彎膝蓋做一次，伸展比目魚肌。", secs=40, rec=True)
X("pigeon1", "pigeon", 1, "stretch", "鴿式", "每側 45 秒", 110,
  "前腳彎曲放在身前，後腳往後伸直，身體慢慢往前趴。膝蓋痛就改成仰躺的 4 字伸展。", secs=45, floor=True, rec=True)
X("fig4_1", "pigeon", 1, "stretch", "坐姿 4 字伸展", "每側 40 秒", 100,
  "坐在椅子上，一腳腳踝放到另一腳膝蓋上，背打直往前傾。", secs=40, rec=True)
X("child1", "child", 1, "stretch", "嬰兒式", "45 秒", 60,
  "跪坐往前趴，手往前伸，放鬆下背，慢慢深呼吸。", secs=45, floor=True, rec=True)
X("quad1", "quad", 1, "stretch", "站姿大腿前側伸展", "每側 40 秒", 100,
  "扶牆，手抓同側腳踝往屁股拉，膝蓋朝下，骨盆微微往前推。", secs=40, rec=True)
X("adductor1", "adductor", 1, "stretch", "大腿內側伸展", "每側 40 秒", 100,
  "雙腳打開站，重心移到一側彎膝，另一腳伸直，感覺大腿內側拉開。", secs=40, rec=True)

# ── 跑姿技術 ──
X("amarch1", "askip", 1, "drill", "A 字踏步", "2 趟 × 15 公尺", 90,
  "原地或慢慢往前，抬膝到髖部高度、腳掌在身體正下方落地，手臂配合擺。", rec=True)
X("askip2", "askip", 2, "drill", "A 字跳步", "3 趟 × 20 公尺", 120,
  "A 字踏步加上小跳，腳掌輕快地往下踩，身體挺直不要後仰。", easier="改回 A 字踏步。", impact=True)
X("bskip3", "askip", 3, "drill", "B 字跳步", "3 趟 × 20 公尺", 130,
  "A 字跳步抬膝後把小腿往前伸，再像爪子一樣往後扒地。", easier="改回 A 字跳步。", impact=True)
X("wallmarch1", "wallmarch", 1, "drill", "推牆抬膝", "3 組 × 每側 8 下", 100,
  "雙手推牆、身體前傾成一直線，輪流快速抬膝，練跑步時的抬腿姿勢。", rec=True)
X("wallmarch2", "wallmarch", 2, "drill", "推牆快速換腳", "3 組 × 10 秒", 100,
  "推牆姿勢，左右腳快速交換抬膝 10 秒，落地輕、身體不要晃。", secs=10, easier="改回慢速抬膝。", impact=True)
X("ankling1", "ankling", 1, "drill", "小碎步", "3 趟 × 15 公尺", 90,
  "膝蓋幾乎不彎，用腳踝彈性小步往前，腳掌輕輕點地，步頻越快越好。", rec=True)
X("butt1", "buttkick", 1, "drill", "踢臀小跑", "2 趟 × 20 公尺", 90,
  "慢慢往前小跑，腳跟往屁股方向收，步伐小、身體挺直。", rec=True)
X("carioca1", "carioca", 1, "drill", "交叉步", "每邊 2 趟 × 15 公尺", 110,
  "側身往旁邊移動，後腳輪流從前面、後面交叉，髖部跟著轉，上身面向前。", rec=True)
X("armswing1", "armswing", 1, "drill", "坐姿擺臂", "3 組 × 20 秒", 90,
  "坐在地上或椅子邊，手肘彎 90 度，前不過中線、後到口袋，越擺越快再放慢。", secs=20, rec=True)
X("highknee2", "highknee", 2, "drill", "原地高抬腿", "3 組 × 15 秒", 100,
  "原地快速抬膝，腳掌落在身體正下方，落地輕、手臂用力擺。", secs=15, easier="改成 A 字踏步。", impact=True)
X("strides3", "strides", 3, "drill", "加速跑", "4 趟 × 60 公尺", 180,
  "從慢跑漸漸加速到約 5K 配速，最後 10 公尺放鬆減速，走回來再跑下一趟。", easier="3 趟、速度不要太快。", impact=True)

# ── 跳躍（增強式） ──
X("pogo1", "pogo", 1, "plyo", "原地雙腳彈跳", "3 組 × 15 下", 100,
  "膝蓋幾乎不彎，用腳踝的彈性小小地跳，像皮球一樣，落地聲音越小越好。", easier="改成快速提踵。", impact=True)
X("pogo2", "pogo", 2, "plyo", "前後左右彈跳", "3 組 × 每個方向 6 下", 120,
  "雙腳小跳畫十字：前、後、左、右，落地輕、膝蓋不要往內倒。", easier="改回原地彈跳。", impact=True)
X("pogo3", "pogo", 3, "plyo", "單腳彈跳", "3 組 × 每側 10 下", 130,
  "單腳原地小跳，用腳踝彈，骨盆保持水平。", easier="雙腳做。", impact=True)
X("jumpsq2", "jumpsq", 2, "plyo", "深蹲跳", "3 組 × 6 下", 110,
  "蹲到一半往上跳，落地時屁股往後坐、膝蓋對準腳尖，停一下再跳下一個。", easier="深蹲加踮腳，不跳離地。", impact=True)
X("lathop2", "lathop", 2, "plyo", "左右滑冰跳", "3 組 × 每側 6 下", 120,
  "往側邊跳到單腳落地並停穩 1 秒，再跳回另一邊。", easier="跳近一點、雙腳落地。", impact=True)
X("splitjump3", "lathop", 3, "plyo", "弓箭步交換跳", "3 組 × 8 下", 120,
  "弓箭步姿勢往上跳，空中前後腳交換，落地輕。", easier="改回滑冰跳。", impact=True)
X("rope1", "rope", 1, "plyo", "假想跳繩", "3 組 × 30 秒", 120,
  "手做跳繩的動作，雙腳小小地跳，落在前腳掌。", secs=30, easier="改成原地踏步。", impact=True)

# ── 恢復有氧（只用在恢復日） ──
CARDIO = {
    "walk": {"name": "輕鬆走路", "cue": "可以講話的速度，最後幾分鐘走慢一點。"},
    "bike": {"name": "輕鬆騎車", "cue": "飛輪或公路車都可以，用很輕的檔位、踩快一點，心率保持在輕鬆跑以下。"},
    "swim": {"name": "輕鬆游泳", "cue": "用自己最放鬆的游法，游游停停也可以，重點是讓身體動起來。"},
}

BY_ID = {e["id"]: e for e in EXERCISES}
