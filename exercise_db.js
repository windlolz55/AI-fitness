// exercise_db.js
// 參考 openGym 資料結構（target / secondaryMuscles / equipment / instructions）整理繁體中文肌群與動作要領

const EXERCISE_DB = [
    {
        category: "胸部 (大肌群)",
        tab: "weight",
        exercises: [
            {
                name: "啞鈴臥推",
                enName: "Dumbbell Bench Press",
                type: "weight", defaultSets: 4, defaultReps: "8下",
                equipment: "啞鈴、平板凳",
                target: "胸大肌中束",
                secondaryMuscles: ["三角肌前束", "肱三頭肌"],
                instructions: [
                    "仰臥於平板凳，雙腳穩踩地面，肩胛骨微微後收下壓，保持自然微拱腰。",
                    "雙手握啞鈴置於胸側，手肘與軀幹呈約 45°–60°（避免過度外展至 90° 傷肩）。",
                    "吐氣時以胸肌發力向上推起，頂端不完全鎖死手肘，感受胸大肌收縮。",
                    "吸氣時有控制地慢速下放至啞鈴接近胸線兩側，再重複動作。"
                ]
            },
            {
                name: "啞鈴上斜臥推",
                enName: "Dumbbell Incline Bench Press",
                type: "weight", defaultSets: 4, defaultReps: "8下",
                equipment: "啞鈴、上斜凳 (30°)",
                target: "胸大肌上束",
                secondaryMuscles: ["三角肌前束", "肱三頭肌"],
                instructions: [
                    "將臥推凳調至 30° 左右（角度過陡會過度代償前三角肌），雙腳踩穩。",
                    "肩胛骨收緊貼凳，啞鈴置於上胸兩側，前臂垂直於地面。",
                    "吐氣向上推至上胸正上方，頂端微向內靠攏但不互相撞擊。",
                    "吸氣緩慢下放，感受上胸充分拉伸後再推起。"
                ]
            },
            {
                name: "啞鈴下斜臥推",
                enName: "Dumbbell Decline Bench Press",
                type: "weight", defaultSets: 4, defaultReps: "8下",
                equipment: "啞鈴、下斜凳",
                target: "胸大肌下束",
                secondaryMuscles: ["肱三頭肌", "三角肌前束"],
                instructions: [
                    "雙腳勾穩下斜凳護墊，仰臥並收緊肩胛骨，保持核心穩定。",
                    "雙手握啞鈴於下胸外側，手肘微內收約 45°。",
                    "吐氣垂直向上推起至胸口正上方，專注下胸收縮發力。",
                    "吸氣慢速下放至下胸兩側，避免借力反彈。"
                ]
            },
            {
                name: "啞鈴飛鳥",
                enName: "Dumbbell Fly",
                type: "weight", defaultSets: 3, defaultReps: "10下",
                equipment: "啞鈴、平板凳",
                target: "胸大肌（內側與拉伸）",
                secondaryMuscles: ["三角肌前束"],
                instructions: [
                    "仰臥於平板凳，雙手掌心相對將啞鈴舉於胸上方，手肘保持微彎固定（約 15°–20°）。",
                    "吸氣時以肩關節為軸，將雙臂向兩側劃弧線展開，直到胸肌有明顯拉伸感（手肘約與肩同高即可）。",
                    "吐氣時想像環抱大樹，用胸肌夾緊的力道將啞鈴弧形拉回胸上方。",
                    "全程保持手肘角度不變，避免變成臥推動作。"
                ]
            },
            {
                name: "啞鈴單臂提舉",
                enName: "Single-Arm Dumbbell Low-to-High Raise",
                type: "weight", defaultSets: 3, defaultReps: "10下",
                equipment: "啞鈴",
                target: "胸大肌上束",
                secondaryMuscles: ["三角肌前束", "核心肌群"],
                instructions: [
                    "站姿核心收緊，單手掌心朝上握啞鈴垂於大腿前外側，手肘微彎鎖定。",
                    "吐氣時沿斜上方朝對側鎖骨/肩部方向弧線抬起，感受上胸內側收縮。",
                    "在頂端短暫停頓 1 秒擠壓胸肌，避免聳肩或身體後仰借力。",
                    "吸氣緩慢控制下放回起始位，完成單側組數後換邊。"
                ]
            }
        ]
    },
    {
        category: "背部 (大肌群)",
        tab: "weight",
        exercises: [
            {
                name: "俯身啞鈴划船",
                enName: "Dumbbell Bent-Over Row",
                type: "weight", defaultSets: 4, defaultReps: "8下",
                equipment: "啞鈴",
                target: "背闊肌、中下斜方肌",
                secondaryMuscles: ["菱形肌", "三角肌後束", "肱二頭肌", "豎脊肌"],
                instructions: [
                    "雙腳與肩同寬，屈髖俯身約 45°，背部打直、核心收緊，雙手自然垂放啞鈴。",
                    "吐氣時先啟動肩胛後收，手肘貼近身體向後上方拉至髖部兩側。",
                    "頂端停頓感受背部擠壓，避免用手臂硬拉或聳肩。",
                    "吸氣緩慢下放至手臂伸直，保持軀幹穩定不晃動。"
                ]
            },
            {
                name: "單臂啞鈴划船",
                enName: "One-Arm Dumbbell Row",
                type: "weight", defaultSets: 4, defaultReps: "8下",
                equipment: "啞鈴、平板凳",
                target: "背闊肌",
                secondaryMuscles: ["菱形肌", "斜方肌中束", "三角肌後束", "肱二頭肌"],
                instructions: [
                    "同側手掌與膝蓋撐於平板凳上，背部保持平直與地面平行，另一腳穩踩地面。",
                    "持啞鈴手自然下垂，感受背闊肌充分伸展但不圓肩。",
                    "吐氣時手肘沿身體側面朝臀部方向劃弧拉起，拉至啞鈴靠近腰側。",
                    "吸氣有控制地緩慢下放，避免旋轉軀幹借力。"
                ]
            },
            {
                name: "上斜啞鈴划船",
                enName: "Chest-Supported Dumbbell Row",
                type: "weight", defaultSets: 4, defaultReps: "8下",
                equipment: "啞鈴、上斜凳 (30°–45°)",
                target: "中下斜方肌、菱形肌",
                secondaryMuscles: ["背闊肌", "三角肌後束", "肱二頭肌"],
                instructions: [
                    "趴臥於 30°–45° 上斜凳，胸部貼緊靠墊（減少下背代償），雙手自然垂握啞鈴。",
                    "吐氣時雙肩下壓，手肘向後上方拉起並向內夾緊肩胛骨。",
                    "頂端停頓 1 秒感受上背與中背收縮。",
                    "吸氣緩慢放回起始位，全程胸部不離開靠墊。"
                ]
            }
        ]
    },
    {
        category: "臀腿 (大肌群)",
        tab: "weight",
        exercises: [
            {
                name: "高腳杯深蹲",
                enName: "Dumbbell Goblet Squat",
                type: "weight", defaultSets: 4, defaultReps: "8下",
                equipment: "啞鈴",
                target: "股四頭肌、臀大肌",
                secondaryMuscles: ["腿後肌群", "內收肌", "核心肌群"],
                instructions: [
                    "雙腳略寬於肩、腳尖微朝外，雙手托住單顆啞鈴一端貼近胸前，手肘朝下。",
                    "吸氣收緊核心，屈髖屈膝同時下蹲，膝蓋沿腳尖方向打開不內扣。",
                    "蹲至大腿至少平行地面（手肘可輕觸膝蓋內側），保持背部挺直不眨屁股。",
                    "吐氣腳掌均勻踩地發力站起，頂端收緊臀部。"
                ]
            },
            {
                name: "啞鈴硬拉",
                enName: "Dumbbell Deadlift",
                type: "weight", defaultSets: 4, defaultReps: "8下",
                equipment: "啞鈴",
                target: "臀大肌、腿後肌群",
                secondaryMuscles: ["股四頭肌", "豎脊肌", "前臂握力", "核心肌群"],
                instructions: [
                    "雙腳與肩同寬，雙手握啞鈴置於大腿前側或體側，收緊核心與背闊肌。",
                    "吸氣時臀部向後推並配合適度屈膝，讓啞鈴貼近脛骨垂直下放，全程保持脊椎中立。",
                    "下放至啞鈴約在小腿中段高度，感受腿後與臀部張力。",
                    "吐氣雙腳蹬地、髖部向前推回站立姿，避免頂端過度後仰折腰。"
                ]
            },
            {
                name: "啞鈴直腿硬拉",
                enName: "Dumbbell Romanian Deadlift (RDL)",
                type: "weight", defaultSets: 4, defaultReps: "8下",
                equipment: "啞鈴",
                target: "腿後肌群（膕繩肌）",
                secondaryMuscles: ["臀大肌", "豎脊肌", "核心肌群"],
                instructions: [
                    "雙腳與髖同寬，膝蓋保持微彎鎖定（約 10°–15°，非完全死直），啞鈴貼大腿前側。",
                    "吸氣時純以髖關節為軸將臀部向後水平推出，啞鈴沿大腿與小腿緊貼下滑。",
                    "下放至膝下約小腿中段、腿後有強烈緊繃感且背部不圓背即止。",
                    "吐氣由臀部與腿後發力將髖部前推回正，全程背部打直。"
                ]
            },
            {
                name: "保加利亞單腿蹲",
                enName: "Bulgarian Split Squat",
                type: "weight", defaultSets: 3, defaultReps: "10下",
                equipment: "啞鈴、平板凳",
                target: "股四頭肌、臀大肌",
                secondaryMuscles: ["腿後肌群", "臀中肌", "核心肌群"],
                instructions: [
                    "背對平板凳站立，將後腳腳背輕放於凳面，前腳跨出適當步距，雙手持啞鈴垂於體側。",
                    "吸氣時重心放在前腳，軀幹可微前傾（偏臀）或挺直（偏股四頭），控制垂直下蹲。",
                    "下蹲至後膝接近地面、前腿膝蓋對齊腳尖不內扣。",
                    "吐氣以前腳腳跟與全掌發力推起，完成單邊後換腳。"
                ]
            },
            {
                name: "啞鈴臀橋",
                enName: "Dumbbell Glute Bridge",
                type: "weight", defaultSets: 4, defaultReps: "10下",
                equipment: "啞鈴",
                target: "臀大肌",
                secondaryMuscles: ["腿後肌群", "核心肌群"],
                instructions: [
                    "仰臥屈膝、雙腳與髖同寬踩穩地面，雙手將啞鈴穩放於髖部摺痕處（可墊毛巾）。",
                    "吐氣時腳跟踩地、臀部發力將骨盆向上頂起，直到肩、髖、膝呈一直線。",
                    "頂端收緊臀部停頓 1–2 秒，肋骨微收避免用下背代償拱腰。",
                    "吸氣緩慢下放至臀部輕觸地面，再進行下一次。"
                ]
            }
        ]
    },
    {
        category: "肱三頭肌 (小肌群)",
        tab: "weight",
        exercises: [
            {
                name: "頸後啞鈴臂屈伸",
                enName: "Seated Dumbbell Overhead Triceps Extension",
                type: "weight", defaultSets: 3, defaultReps: "10下",
                equipment: "啞鈴",
                target: "肱三頭肌（長頭）",
                secondaryMuscles: ["核心肌群"],
                instructions: [
                    "坐姿或站姿收緊核心，雙手交疊托住單顆啞鈴內側舉過頭頂，大臂貼近耳朵固定。",
                    "吸氣時手肘保持朝前不外擴，緩慢屈肘將啞鈴下放至頸後，感受三頭肌充分拉伸。",
                    "吐氣時以肱三頭肌發力向上伸直手臂回起始位。",
                    "全程大臂盡量不動，避免肋骨外翻或折腰借力。"
                ]
            },
            {
                name: "俯身臂屈伸",
                enName: "Dumbbell Triceps Kickback",
                type: "weight", defaultSets: 3, defaultReps: "10下",
                equipment: "啞鈴",
                target: "肱三頭肌（外側頭與長頭）",
                secondaryMuscles: ["三角肌後束"],
                instructions: [
                    "屈髖俯身或單手扶凳，保持背部平直，將持啞鈴的大臂夾緊體側並抬至與地面平行。",
                    "吐氣時大臂鎖定不動，純靠肘關節向後伸展至手臂完全打直。",
                    "頂端刻意收縮三頭肌停頓 1 秒，避免甩動啞鈴借力。",
                    "吸氣緩慢放回小臂垂直地面（約 90°），再重複動作。"
                ]
            },
            {
                name: "鑽石啞鈴臥推",
                enName: "Dumbbell Close-Grip Crush Press",
                type: "weight", defaultSets: 3, defaultReps: "10下",
                equipment: "啞鈴、平板凳",
                target: "肱三頭肌",
                secondaryMuscles: ["胸大肌內側", "三角肌前束"],
                instructions: [
                    "仰臥於平板凳，雙手掌心相對將兩顆啞鈴緊緊靠攏併排於胸口上方。",
                    "吸氣時保持兩顆啞鈴互壓貼緊、手肘緊貼軀幹兩側，垂直下放至胸口。",
                    "吐氣時由肱三頭肌與內胸發力向上推起。",
                    "全程維持啞鈴緊貼與手肘夾緊，感受三頭肌持續張力。"
                ]
            }
        ]
    },
    {
        category: "肱二頭肌 (小肌群)",
        tab: "weight",
        exercises: [
            {
                name: "啞鈴彎舉",
                enName: "Dumbbell Bicep Curl",
                type: "weight", defaultSets: 3, defaultReps: "10下",
                equipment: "啞鈴",
                target: "肱二頭肌",
                secondaryMuscles: ["肱肌", "肱橈肌（前臂）"],
                instructions: [
                    "站姿核心收緊，雙手持啞鈴垂於體側，大臂貼緊身體兩側固定。",
                    "吐氣時掌心朝上（可由對握旋轉至掌心朝上）彎曲手肘將啞鈴舉至肩前。",
                    "頂端停頓 1 秒擠壓二頭肌，手肘不要大幅往前甩動。",
                    "吸氣緩慢有控制地下放至手臂接近伸直，避免身體前後晃動借力。"
                ]
            },
            {
                name: "上斜啞鈴彎舉",
                enName: "Incline Dumbbell Curl",
                type: "weight", defaultSets: 3, defaultReps: "10下",
                equipment: "啞鈴、上斜凳 (45°–60°)",
                target: "肱二頭肌（長頭拉伸）",
                secondaryMuscles: ["肱肌", "前臂肌群"],
                instructions: [
                    "將斜凳調至 45°–60°，背部與後腦勺貼緊椅背，雙手持啞鈴自然垂直於肩後方。",
                    "保持大臂垂直地面且手肘固定在身體後方，感受二頭肌長頭預先拉長。",
                    "吐氣彎曲手肘將啞鈴舉起，手肘不往前抬離起始位置。",
                    "吸氣慢速下放到底端完全伸展，再進行下一次。"
                ]
            },
            {
                name: "啞鈴斜托彎舉",
                enName: "Dumbbell Preacher Curl",
                type: "weight", defaultSets: 3, defaultReps: "10下",
                equipment: "啞鈴、牧師椅/斜凳",
                target: "肱二頭肌（短頭）、肱肌",
                secondaryMuscles: ["肱橈肌"],
                instructions: [
                    "將大臂後側穩穩貼靠在斜托墊上，腋下貼緊靠墊頂端以消除身體借力。",
                    "吐氣時由二頭肌發力將啞鈴向上彎舉，手腕保持中立不向內折腕。",
                    "頂端收縮停頓，避免舉得太高超過垂直線導致張力流失。",
                    "吸氣慢速下放至手臂接近伸直（微留餘度不鎖死關節）。"
                ]
            },
            {
                name: "集中彎舉",
                enName: "Dumbbell Concentration Curl",
                type: "weight", defaultSets: 3, defaultReps: "10下",
                equipment: "啞鈴、平板凳",
                target: "肱二頭肌（肌峰孤立）",
                secondaryMuscles: ["肱肌"],
                instructions: [
                    "坐於凳緣、雙腿打開，持啞鈴一側的手肘後側穩抵在同側大腿內側。",
                    "吐氣時大臂緊貼大腿不動，純靠二頭肌收縮將啞鈴彎舉向肩部。",
                    "頂端可輕微將小指往內旋加強頂峰收縮，停頓 1 秒。",
                    "吸氣緩慢控制下放至底端，完成單側後換手。"
                ]
            }
        ]
    },
    {
        category: "肩部 (小肌群)",
        tab: "weight",
        exercises: [
            {
                name: "啞鈴推舉",
                enName: "Dumbbell Shoulder Press",
                type: "weight", defaultSets: 3, defaultReps: "10下",
                equipment: "啞鈴",
                target: "三角肌前束、中束",
                secondaryMuscles: ["肱三頭肌", "斜方肌上束", "核心肌群"],
                instructions: [
                    "坐姿（靠背約 75°–85°）或站姿收緊核心，雙手持啞鈴置於耳側，手肘略微內收約 30°（肩胛骨平面）。",
                    "吐氣時將啞鈴垂直向上推至頭頂上方，頂端啞鈴微靠近但不相撞。",
                    "保持肋骨下沉，避免腰部過度前拱借力。",
                    "吸氣慢速控制下放至啞鈴約與耳垂同高，再推起。"
                ]
            },
            {
                name: "阿諾德推舉",
                enName: "Arnold Dumbbell Press",
                type: "weight", defaultSets: 3, defaultReps: "10下",
                equipment: "啞鈴",
                target: "三角肌前束、中束",
                secondaryMuscles: ["肱三頭肌", "斜方肌上束"],
                instructions: [
                    "起始姿將啞鈴舉於胸前、掌心朝向自己，手肘置於身體前方。",
                    "吐氣推起時順勢將雙肘向外展開並旋轉手腕，推至頂端時掌心朝前。",
                    "吸氣下放時依相反軌跡邊降邊內旋手腕，回到掌心朝自己的起始位。",
                    "全程動作流暢受控，不要急拉或聳肩。"
                ]
            },
            {
                name: "啞鈴側平舉",
                enName: "Dumbbell Lateral Raise",
                type: "weight", defaultSets: 3, defaultReps: "12下",
                equipment: "啞鈴",
                target: "三角肌中束",
                secondaryMuscles: ["斜方肌上束", "三角肌前束"],
                instructions: [
                    "站姿微前傾、核心收緊，雙手持啞鈴垂於體側或微前方，手肘保持微彎固定。",
                    "吐氣時以「手肘帶動」向斜前方約 30°（肩胛平面）舉起至與肩同高。",
                    "全程保持沉肩不聳肩，手腕高度不超過手肘，感受肩外側發力。",
                    "吸氣慢速有控制地下放，避免靠慣性甩動身體。"
                ]
            },
            {
                name: "俯身啞鈴側平舉",
                enName: "Dumbbell Bent-Over Rear Delt Fly",
                type: "weight", defaultSets: 3, defaultReps: "12下",
                equipment: "啞鈴",
                target: "三角肌後束",
                secondaryMuscles: ["菱形肌", "中下斜方肌", "岡下肌"],
                instructions: [
                    "屈髖俯身至軀幹接近平行地面，背部打直，雙手持較輕啞鈴自然垂放於胸下。",
                    "吐氣時手肘微彎，以三角肌後束發力將手臂向兩側弧形平舉（非用力往內夾背）。",
                    "舉至大臂與地面平行時短暫停頓，避免聳肩或起身借力。",
                    "吸氣緩慢放回起始位，保持後束持續張力。"
                ]
            }
        ]
    },
    {
        category: "肩袖 (輔助項)",
        tab: "weight",
        exercises: [
            {
                name: "仰臥直臂上拉",
                enName: "Dumbbell Pullover",
                type: "weight", defaultSets: 3, defaultReps: "15下",
                equipment: "啞鈴、平板凳",
                target: "前鋸肌、背闊肌、胸大肌",
                secondaryMuscles: ["肱三頭肌長頭", "肩袖穩定肌群"],
                instructions: [
                    "仰臥於平板凳，雙手托住單顆啞鈴一端舉於胸上方，手肘保持微彎固定。",
                    "吸氣收緊核心與肋骨，將啞鈴緩慢向頭頂後方劃弧下放，感受胸廓與背闊肌充分伸展。",
                    "下放至大臂約與地面平行（肩關節無不適為原則），避免腰部大幅離凳。",
                    "吐氣時由背闊肌與胸肌協同發力，沿原弧線拉回胸上方。"
                ]
            },
            {
                name: "啞鈴過頂前平舉",
                enName: "Dumbbell Overhead Front Raise",
                type: "weight", defaultSets: 3, defaultReps: "15下",
                equipment: "啞鈴",
                target: "三角肌前束、前鋸肌",
                secondaryMuscles: ["肩袖穩定肌群", "下斜方肌", "核心肌群"],
                instructions: [
                    "站姿核心收緊、骨盆中立，雙手正握或對握輕重量啞鈴垂於大腿前側。",
                    "吐氣時保持手肘微彎與沉肩，將啞鈴沿身體前方平滑舉起過頭頂。",
                    "在頂端保持核心鎖緊不折腰，感受肩關節穩定與上舉控制。",
                    "吸氣緩慢控制下放回大腿前側，避免慣性擺盪。"
                ]
            }
        ]
    },
    {
        category: "前臂 (輔助項)",
        tab: "weight",
        exercises: [
            {
                name: "啞鈴錘式彎舉",
                enName: "Dumbbell Hammer Curl",
                type: "weight", defaultSets: 3, defaultReps: "15下",
                equipment: "啞鈴",
                target: "肱橈肌（前臂）、肱肌",
                secondaryMuscles: ["肱二頭肌長頭"],
                instructions: [
                    "站姿雙手採「掌心相對（對握）」方式握啞鈴，大臂緊貼身體兩側。",
                    "吐氣時保持拳眼朝上、手腕中立，彎曲手肘將啞鈴舉至肩前。",
                    "頂端停頓 1 秒感受前臂外側與上臂深層收縮。",
                    "吸氣緩慢控制下放回體側，全程大臂不前後晃動。"
                ]
            },
            {
                name: "背後腕彎舉",
                enName: "Behind-the-Back Wrist Curl",
                type: "weight", defaultSets: 3, defaultReps: "15下",
                equipment: "啞鈴/槓鈴",
                target: "前臂屈腕肌群",
                secondaryMuscles: ["手指握力肌群"],
                instructions: [
                    "站姿雙手於臀部後方反握（掌心朝後）持啞鈴，手臂自然伸直。",
                    "吸氣時微鬆手指讓啞鈴滾至指尖位置，手腕自然向下伸展。",
                    "吐氣時收緊手指並向上捲動手腕，將啞鈴朝天花板方向勾起。",
                    "頂端停頓感受前臂內側充血後，慢速下放重複。"
                ]
            }
        ]
    },
    {
        category: "小腿 (輔助項)",
        tab: "weight",
        exercises: [
            {
                name: "啞鈴單腿提踵",
                enName: "Single-Leg Dumbbell Calf Raise",
                type: "weight", defaultSets: 3, defaultReps: "15下",
                equipment: "啞鈴、階梯/墊片",
                target: "腓腸肌、比目魚肌（小腿）",
                secondaryMuscles: ["足底穩定肌群"],
                instructions: [
                    "單腳前腳掌踩於階梯或槓片邊緣，同側手持啞鈴，另一手輕扶牆壁或柱子保持平衡。",
                    "吸氣時腳跟緩慢下壓低於水平面，感受小腿充分拉伸。",
                    "吐氣時用前腳掌發力將腳跟踮到最高點，頂端停頓 1–2 秒擠壓小腿。",
                    "避免利用彈跳借力，完成單側組數後換腳。"
                ]
            }
        ]
    },
    {
        category: "腰腹 (輔助項)",
        tab: "weight",
        exercises: [
            {
                name: "負重捲腹",
                enName: "Weighted Crunch",
                type: "weight", defaultSets: 3, defaultReps: "15下",
                equipment: "啞鈴/槓片、瑜珈墊",
                target: "腹直肌",
                secondaryMuscles: ["腹斜肌"],
                instructions: [
                    "仰臥屈膝踩地，雙手抱啞鈴貼於胸口或輕置於額前，下背貼緊地面。",
                    "吐氣時想像將肋骨捲向骨盆，純靠腹部發力將肩胛骨捲離地面即可（不需整個人坐起）。",
                    "頂端停頓 1 秒用力擠壓腹肌，避免雙手拉扯頸部。",
                    "吸氣緩慢放回肩背輕觸墊面，保持腹肌持續張力。"
                ]
            },
            {
                name: "啞鈴傳遞",
                enName: "Dumbbell Russian Twist / Pass-Through",
                type: "weight", defaultSets: 3, defaultReps: "15下",
                equipment: "啞鈴",
                target: "腹內外斜肌、腹直肌",
                secondaryMuscles: ["核心穩定肌群", "髖屈肌"],
                instructions: [
                    "坐姿或站姿核心收緊，若為坐姿將上半身微後傾約 45° 並保持背部平直。",
                    "吐氣時收緊腹部，雙手將啞鈴從身體一側穩定傳遞/轉移至另一側。",
                    "全程以核心抗旋轉或可控旋轉發力，避免骨盆大幅晃動或圓背。",
                    "保持均勻呼吸節奏，左右交替完成目標次數。"
                ]
            }
        ]
    },
    {
        category: "居家有氧動作",
        tab: "cardio",
        exercises: [
            {
                name: "胯下擊掌",
                enName: "Under-Leg Clap",
                type: "weight", defaultSets: 4, defaultReps: "50下",
                equipment: "徒手",
                target: "核心肌群、心肺耐力",
                secondaryMuscles: ["髖屈肌", "股四頭肌", "肩部"],
                instructions: [
                    "雙腳與肩同寬站立，雙臂向兩側或上方展開，保持抬頭挺胸。",
                    "吐氣時核心發力將一側大腿抬高至膝蓋超過髖部，同時雙手在大腿下方擊掌。",
                    "落腳時前腳掌輕柔著地緩衝，立刻換另一側高抬腿擊掌。",
                    "保持軀幹直立，避免為了拍手而過度彎腰駝背。"
                ]
            },
            {
                name: "同側提膝",
                enName: "Standing Side Knee Crunch",
                type: "weight", defaultSets: 4, defaultReps: "50下",
                equipment: "徒手",
                target: "腹斜肌、心肺耐力",
                secondaryMuscles: ["髖屈肌", "臀中肌"],
                instructions: [
                    "雙腳與肩同寬站立，雙手輕扶耳側或高舉過頭。",
                    "吐氣時將右側膝蓋向外上方提起，同時右側手肘向下朝膝蓋靠攏，擠壓側腹。",
                    "感受側腰收縮後迅速回正，立刻換左側重複動作。",
                    "保持穩定節奏與自然呼吸，全程核心微收。"
                ]
            },
            {
                name: "提膝下壓",
                enName: "High Knee Pull-Down",
                type: "weight", defaultSets: 4, defaultReps: "左右各30下",
                equipment: "徒手",
                target: "腹直肌、心肺耐力",
                secondaryMuscles: ["髖屈肌", "背闊肌", "肩部"],
                instructions: [
                    "站姿單腳微後撤點地，雙臂向斜上方高舉伸展。",
                    "吐氣時迅速將後腳膝蓋向上提至胸前，同時雙手用力向下拉至膝蓋兩側，配合捲腹收緊核心。",
                    "動作乾脆有力，落腳輕盈，保持節奏連貫提升心率。",
                    "完成單側次數後立即換另一邊執行。"
                ]
            },
            {
                name: "開合跳 (或快速直拳)",
                enName: "Jumping Jacks / Fast Punches",
                type: "weight", defaultSets: 4, defaultReps: "左右各30下",
                equipment: "徒手",
                target: "全身心肺耐力",
                secondaryMuscles: ["小腿", "股四頭肌", "肩部", "核心肌群"],
                instructions: [
                    "開合跳：雙腳起跳向兩側打開同時雙臂舉過頭頂，前腳掌輕盈落地、膝蓋微彎緩衝，再跳回併攏。",
                    "快速直拳（低衝擊替代）：雙腳微蹲站穩、核心收緊，左右手快速交替向前出拳並帶動微幅轉體。",
                    "全程保持順暢節奏與均勻呼吸，切勿憋氣。",
                    "注意落地時膝蓋對齊腳尖，避免膝關節內扣。"
                ]
            }
        ]
    },
    {
        category: "徒手與核心",
        tab: "cardio",
        exercises: [
            {
                name: "平板支撐",
                enName: "Forearm Plank",
                type: "time", defaultSets: 3, defaultReps: "1分",
                equipment: "徒手、瑜珈墊",
                target: "腹橫肌、腹直肌（深層核心）",
                secondaryMuscles: ["肩部穩定肌", "臀大肌", "股四頭肌"],
                instructions: [
                    "雙肘置於肩關節正下方撐地，前臂平行或雙手輕握，雙腳腳尖撐地。",
                    "收緊腹部與臀部、微捲骨盆（後傾），讓頭、肩、臀、腳踝呈一直線。",
                    "視線看向前臂之間保持頸椎中立，避免塌腰或屁股翹得過高。",
                    "全程保持穩定深呼吸，撐住目標時間。"
                ]
            },
            {
                name: "波比跳",
                enName: "Burpee",
                type: "weight", defaultSets: 3, defaultReps: "15下",
                equipment: "徒手",
                target: "全身爆發力、心肺耐力",
                secondaryMuscles: ["胸大肌", "股四頭肌", "臀大肌", "核心肌群", "肩部"],
                instructions: [
                    "站姿下蹲雙手撐地與肩同寬，雙腳向後跳成高位平板支撐姿（核心鎖緊不塌腰）。",
                    "依體能可選擇做一下伏地挺身，或直接保持平板支撐 1 拍。",
                    "雙腳迅速向前跳回雙手外側，隨即順勢向上垂直跳起並雙手高舉。",
                    "落地時膝蓋微彎緩衝，流暢銜接下一次動作。"
                ]
            },
            {
                name: "下斜伏地挺身",
                enName: "Decline Push-Up",
                type: "weight", defaultSets: 4, defaultReps: "12下",
                equipment: "徒手、穩固高台/床緣",
                target: "胸大肌上束",
                secondaryMuscles: ["三角肌前束", "肱三頭肌", "核心肌群"],
                instructions: [
                    "雙腳墊高置於穩固凳面或台階上，雙手略寬於肩撐地，頭到腳維持一直線。",
                    "核心與臀部全程收緊防止塌腰，手肘向斜後方約 45° 彎曲下放。",
                    "吸氣下放至胸口接近地面，感受上胸與前三角肌張力。",
                    "吐氣用力推回起始位，頂端推開肩胛骨但不鎖死手肘。"
                ]
            },
            {
                name: "一般伏地挺身",
                enName: "Standard Push-Up",
                type: "weight", defaultSets: 4, defaultReps: "12下",
                equipment: "徒手",
                target: "胸大肌",
                secondaryMuscles: ["肱三頭肌", "三角肌前束", "核心肌群"],
                instructions: [
                    "雙手略寬於肩撐於胸線兩側，指尖微朝前，核心與臀部收緊使身體呈一直線。",
                    "吸氣時手肘呈約 45° 斜後方彎曲（身體與手臂呈箭頭狀，非 T 字形），有控制地下放。",
                    "下放至胸口距離地面約一拳或輕觸地面，避免頭部下垂。",
                    "吐氣時以胸肌與三頭肌發力推起回到起始位。"
                ]
            }
        ]
    },
    {
        category: "器材有氧",
        tab: "cardio",
        exercises: [
            {
                name: "跑步機",
                enName: "Treadmill",
                type: "cardio", defaultSets: 1, defaultReps: "30分",
                equipment: "跑步機",
                target: "心肺耐力、下肢肌耐力",
                secondaryMuscles: ["股四頭肌", "腿後肌群", "小腿", "臀大肌"],
                instructions: [
                    "保持身體微前傾、視線平視前方，雙手自然擺臂（盡量不緊抓扶手，以免降低消耗並影響體態）。",
                    "步幅適中、腳掌中前段或全掌柔和著地，減少膝關節衝擊。",
                    "若採爬坡快走（如坡度 8–12%、速度 4–5 km/h），能高效燃脂並減少關節壓力。",
                    "結束前保留 3–5 分鐘降速緩走緩和心率。"
                ]
            },
            {
                name: "橢圓機",
                enName: "Elliptical Trainer",
                type: "cardio", defaultSets: 1, defaultReps: "30分",
                equipment: "橢圓機",
                target: "心肺耐力（低衝擊）",
                secondaryMuscles: ["股四頭肌", "臀大肌", "腿後肌群", "上肢推拉肌群"],
                instructions: [
                    "雙腳全掌踩穩踏板，身體挺直核心微收，避免過度前趴在把手上。",
                    "雙手輕握活動把手配合腿部節奏推拉，讓上下肢共同參與提升熱量消耗。",
                    "調整適當阻力避免空轉，膝蓋與腳尖維持同方向。",
                    "適合關節保護日或高強度重訓後的低衝擊燃脂。"
                ]
            },
            {
                name: "腳踏車/飛輪",
                enName: "Stationary Bike / Spin Bike",
                type: "cardio", defaultSets: 1, defaultReps: "30分",
                equipment: "飛輪車/健身車",
                target: "心肺耐力、股四頭肌",
                secondaryMuscles: ["臀大肌", "腿後肌群", "小腿"],
                instructions: [
                    "調整座墊高度至踩到最低點時膝蓋仍保有約 15°–20° 微彎，避免膝蓋過度伸直或擠壓。",
                    "前腳掌踩於踏板中心，雙膝與車身保持平行不外八或內扣。",
                    "上身放鬆微前傾、核心微收，避免聳肩或將全部體重壓在手腕上。",
                    "依目標調整阻力與迴轉速（RPM 70–90 為佳）。"
                ]
            },
            {
                name: "划船機",
                enName: "Rowing Machine",
                type: "cardio", defaultSets: 1, defaultReps: "30分",
                equipment: "划船機",
                target: "全身心肺、背部、下肢",
                secondaryMuscles: ["股四頭肌", "臀大肌", "背闊肌", "核心肌群", "肱二頭肌"],
                instructions: [
                    "牢記發力順序「腿 → 髖 → 手」：先用雙腿全力蹬出，再微後仰開髖，最後雙手將握把拉至下胸。",
                    "回槳順序完全相反「手 → 髖 → 腿」：先伸直手臂、再前傾軀幹、最後才屈膝滑回。",
                    "全程保持背部平直不圓背，避免提早用手臂硬拉。",
                    "阻力檔位建議設於 4–6 即可，重點在流暢節奏與蹬腿發力。"
                ]
            },
            {
                name: "散步/走路",
                enName: "Brisk Walking",
                type: "cardio", defaultSets: 1, defaultReps: "30分",
                equipment: "徒手",
                target: "基礎代謝、恢復性心肺 (Zone 1–2)",
                secondaryMuscles: ["臀部", "腿後肌群", "小腿"],
                instructions: [
                    "抬頭挺胸、目視前方，肩膀自然放鬆並配合雙臂規律前後擺動。",
                    "維持稍快步頻（略微微喘但仍可順暢交談的 Zone 2 強度）燃脂效率最佳。",
                    "腳跟先著地再順勢滾動至前腳掌蹬出，步伐輕快不拖地。",
                    "非常適合休息日拉高日常非運動性熱量消耗（NEAT）且不影響肌肉恢復。"
                ]
            }
        ]
    }
];

function getExerciseInfo(exerciseName) {
    if (!exerciseName || typeof EXERCISE_DB === 'undefined' || !Array.isArray(EXERCISE_DB)) return null;
    const cleanName = exerciseName.replace(/\s*\(.*?\)/g, '').trim();
    for (let cat of EXERCISE_DB) {
        const found = cat.exercises.find(e => {
            const eClean = e.name.replace(/\s*\(.*?\)/g, '').trim();
            return e.name === exerciseName || e.name === cleanName || eClean === cleanName;
        });
        if (found) {
            return {
                ...found,
                categoryName: cat.category.replace(/\s*\(.*?\)/g, '').replace('動作', '').trim()
            };
        }
    }
    return null;
}
window.getExerciseInfo = getExerciseInfo;

function getExerciseCategory(exerciseName) {
    if (!exerciseName) return '';
    const cleanName = exerciseName.replace(/\s*\(.*?\)/g, '').trim();
    
    // 1. 優先直接依據動作庫 (EXERCISE_DB) 查找對應分類
    const info = getExerciseInfo(exerciseName);
    if (info && info.categoryName) return info.categoryName;
    
    // 2. 若為不在動作庫中的自訂動作，根據動作庫分類名稱對齊
    if (cleanName.includes('臥推') || cleanName.includes('夾胸') || cleanName.includes('飛鳥') && !cleanName.includes('反向')) return '胸部';
    if (cleanName.includes('引體向上') || cleanName.includes('划船') || cleanName.includes('下拉') || cleanName.includes('反向飛鳥')) return '背部';
    if (cleanName.includes('深蹲') || cleanName.includes('硬拉') || cleanName.includes('硬舉') || cleanName.includes('臀推') || cleanName.includes('橋式') || cleanName.includes('分腿蹲') || cleanName.includes('弓箭步') || cleanName.includes('保加利亞') || cleanName.includes('腿')) return '臀腿';
    if (cleanName.includes('二頭') || cleanName.includes('彎舉')) return '肱二頭肌';
    if (cleanName.includes('三頭') || cleanName.includes('法式') || cleanName.includes('臂屈伸')) return '肱三頭肌';
    if (cleanName.includes('肩袖')) return '肩袖';
    if (cleanName.includes('推舉') || cleanName.includes('平舉') || cleanName.includes('肩')) return '肩部';
    if (cleanName.includes('前臂') || cleanName.includes('背後腕彎舉')) return '前臂';
    if (cleanName.includes('小腿') || cleanName.includes('提踵')) return '小腿';
    if (cleanName.includes('捲腹') || cleanName.includes('腹') || cleanName.includes('仰臥起坐') || cleanName.includes('轉體') || cleanName.includes('抬腿')) return '腰腹';
    if (cleanName.includes('伏地挺身') || cleanName.includes('平板支撐') || cleanName.includes('死蟲') || cleanName.includes('核心') || cleanName.includes('波比')) return '徒手與核心';
    if (cleanName.includes('跑步機') || cleanName.includes('橢圓機') || cleanName.includes('飛輪') || cleanName.includes('划船機') || cleanName.includes('散步') || cleanName.includes('走路')) return '器材有氧';
    if (cleanName.includes('開合跳') || cleanName.includes('提膝') || cleanName.includes('擊掌') || cleanName.includes('有氧')) return '居家有氧';

    return '';
}
window.getExerciseCategory = getExerciseCategory;
