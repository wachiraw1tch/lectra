import type { LessonPipelineTelemetry, LessonPlan } from "@/types/lesson";

/**
 * Rich, pre-baked 0ms sample lesson for instant public exploration with zero API calls.
 * Topic: Operating Systems — Process Synchronization & The Critical-Section Problem.
 */
export const SAMPLE_LESSON: LessonPlan = {
  id: "sample-os-sync",
  lessonTitle: "Operating Systems: Process Synchronization & Critical-Section Problem",
  overview:
    "เมื่อหลายโปรเซสหรือหลายเธรดเข้าถึงข้อมูลร่วมกันพร้อมกัน ทำไมผลลัพธ์ถึงผิดเพี้ยนได้? บทเรียนนี้พาเจาะลึกตั้งแต่ **Race Condition** ในระดับคำสั่งเครื่อง, **Peterson's Solution & Hardware Atomics**, การเทียบ **Spinlock vs Blocking Mutex/Semaphore** จนถึงการออกแบบ **Bounded-Buffer** โดยไม่ติด Deadlock",
  detectedLanguage: "th",
  mode: "deep_mastery",
  modules: [
    {
      id: "m1",
      title: "Race Condition & The Critical-Section Problem",
      sourceSlides: [1, 2, 3, 4],
      estimatedMinutes: 7,
      coreContent: {
        summary:
          "เมื่อโปรเซสที่ทำงานคู่ขนาน (Concurrent Processes) อ่านและแก้ไข **Shared Memory** พร้อมกันโดยไม่มีการควบคุม ผลลัพธ์จะขึ้นอยู่กับลำดับการสลับทำงานของ CPU ซึ่งเป็นที่มาของ **Race Condition** และโครงสร้าง **Critical-Section Problem**",
        keyPoints: [
          "**Race Condition:** สถานการณ์ที่หลายโปรเซสเข้าถึงและปรับแก้ข้อมูลชุดเดียวกันพร้อมกัน ทำให้ค่าสุดท้ายของข้อมูลขึ้นกับจังหวะเวลาการสลับคิว (Execution Order) ที่คาดเดาไม่ได้ แทนที่จะได้คำตอบที่ถูกต้องเสมอ",
          "**โครงสร้างของ Critical Section:** โค้ดของแต่ละโปรเซสแบ่งออกเป็น 4 ส่วนชัดเจน ได้แก่ **Entry Section** (ขออนุญาตเข้าใช้งาน), **Critical Section** (ส่วนที่แตะต้องตัวแปรร่วม), **Exit Section** (คืนสิทธิ์เมื่อทำเสร็จ) และ **Remainder Section** (โค้ดทั่วไปที่ไม่ยุ่งกับข้อมูลร่วม)",
          "**เงื่อนไขที่ 1 — Mutual Exclusion:** หากโปรเซส `Pᵢ` กำลังทำงานอยู่ใน Critical Section ของตัวเอง จะต้องไม่มีโปรเซสอื่นใดสามารถเข้ามาใน Critical Section ได้ในเวลาเดียวกันเด็ดขาด",
          "**เงื่อนไขที่ 2 — Progress:** หากไม่มีโปรเซสใดอยู่ใน Critical Section และมีบางโปรเซสต้องการเข้า การตัดสินใจว่าใครจะได้เข้าถัดไปต้องพิจารณาเฉพาะโปรเซสที่ไม่อยู่ใน Remainder Section และต้องตัดสินใจให้จบภายในเวลาจำกัด (ไม่บล็อกกันเองตลอดไป)",
          "**เงื่อนไขที่ 3 — Bounded Waiting:** ต้องมีการกำหนดขอบเขตจำนวนครั้งสูงสุดที่โปรเซสอื่นจะแซงเข้า Critical Section ได้ หลังจากที่โปรเซสหนึ่งส่งคำขอเข้าไปแล้ว เพื่อป้องกันไม่ให้โปรเซสใดรอเก้อแบบไม่มีวันได้เข้า (Starvation)",
        ],
      },
      extraContent: {
        gapIdentified:
          "สไลด์เขียนแค่คำสั่ง counter++ ดูเหมือนทำงานรวดเดียวจบ แต่ไม่ได้อธิบายว่าในระดับ CPU Register/Assembly มันถูกแตกเป็นหลายจังหวะจนค่าทับกันได้อย่างไร",
        explanation:
          "แม้ `counter++` จะเป็นโค้ดภาษา C เพียง 1 บรรทัด แต่เมื่อคอมไพล์เป็นคำสั่งเครื่อง (Machine Instructions) CPU ต้องทำแยกกัน 3 ขั้นตอนคือ `LOAD` ค่าจาก RAM เข้า Register, `ADD` ค่าใน Register เพิ่ม 1 แล้วค่อย `STORE` กลับลง RAM หาก OS เกิด **Timer Interrupt / Context Switch** คั่นกลางระหว่างขั้นที่ 2 กับ 3 อีกโปรเซสจะอ่านค่าเก่าไปคำนวณแล้วเขียนทับกันทันที",
        analogy:
          "เหมือนพนักงาน 2 คนเห็นกระดาษโน้ตเขียนยอดสต็อกไว้ 5 ชิ้น คนแรกจำเลข 5 ไปบวกในหัวเป็น 6 แต่ยังไม่ได้เขียนลงกระดาษ ระหว่างนั้นคนที่สองมาดูเลข 5 เหมือนกันแล้วเขียน 6 ลงไป พอคนแรกกลับมาเขียน 6 ทับ ยอดจึงหายไป 1 ชิ้นเต็มๆ",
      },
      detailedExplanation: [
        "คำตอบของคำถามว่าทำไมบรรทัดเดียวอย่าง `counter++` ถึงพังได้ อยู่ที่ความแตกต่างระหว่าง **ภาษาระดับสูง** กับ **คำสั่งเครื่อง (Machine Code)** ในระดับ CPU: ตัวประมวลผลไม่สามารถบวกเลขใน RAM ได้โดยตรง แต่ต้องแตก `counter++` เป็น 3 คำสั่งย่อยคือ (1) `LOAD R₁, counter` ดึงค่าจากหน่วยความจำเข้า Register ส่วนตัวของโปรเซส (2) `ADD R₁, 1` บวกเลขใน ALU และ (3) `STORE counter, R₁` เขียนค่าใหม่กลับลง RAM เพราะ **Scheduler สามารถสั่ง Context Switch แทรกระหว่าง 3 คำสั่งนี้ได้ทุกเมื่อ** และเซฟค่า `R₁` แยกไว้ใน PCB ของใครของมัน เมื่อโปรเซสที่สองเข้ามา `LOAD` ค่าเก่าจาก RAM ก่อนที่โปรเซสแรกจะ `STORE` เสร็จ การอัปเดตของโปรเซสหนึ่งจึงถูกลบทิ้ง (Lost Update) ทันที",
        "ความน่ากลัวของปัญหาลักษณะนี้คือมันเป็น **Heisenbug** — ถ้ารันทดสอบบนเครื่องนักพัฒนาตอน CPU ว่างๆ โปรเซสแรกมักรันครบ 3 คำสั่งก่อนหมด time quantum จึงดูเหมือนโปรแกรมถูกต้อง 100% แต่พอขึ้นระบบจริงที่มีหลายคอร์หรือมีโหลดสูง จังหวะสลับงานจะเปลี่ยนไปจนข้อมูลการเงินหรือตัวนับระบบเพี้ยนแบบสุ่มโดยไม่มี error ฟ้องสักบรรทัด",
        "ด้วยเหตุนี้ ระบบปฏิบัติการจึงกำหนดกรอบการพิสูจน์ความถูกต้องไว้ครบทั้ง 3 ข้อพร้อมกัน: ถ้ามีแค่ Mutual Exclusion แต่ขาด Progress ระบบอาจค้างตาย (Deadlock) โดยไม่มีใครได้เข้าเลย และถ้าขาด Bounded Waiting โปรเซสที่โชคร้ายอาจโดนโปรเซสอื่นแซงคิวไปเรื่อยๆ จนอดตาย (Starvation) ดังนั้นกลไก Synchronization ที่ดีต้องผ่านครบทุกข้อไม่ขาดแม้แต่ข้อเดียว",
      ],
      workedExample: {
        title: "ไล่จังหวะ Register Interleaving ของ counter++ จนเกิด Lost Update",
        scenario:
          "กำหนดตัวแปรร่วม `counter = 5` อยู่ใน Shared RAM โดยมี `P₀` ต้องการรัน `counter++` และ `P₁` ต้องการรัน `counter++` (คำตอบที่ถูกต้องควรเป็น `7`) ลองไล่ทีละจังหวะเมื่อ OS สั่ง Context Switch กลางทาง",
        steps: [
          "**`P₀` รัน `LOAD R₀, counter`:** โปรเซส `P₀` อ่านค่าจาก Shared RAM ได้ `R₀ = 5` (ค่าใน RAM ยังเป็น `5`)",
          "**`P₀` รัน `ADD R₀, 1`:** CPU บวกเลขใน Register ส่วนตัวของ `P₀` ได้ `R₀ = 6` — ทันใดนั้น **Timer Interrupt** เกิดขึ้น! OS เซฟ `R₀ = 6` ลง PCB ของ `P₀` แล้วสลับให้ `P₁` รัน",
          "**`P₁` รัน `LOAD R₁, counter` และ `ADD R₁, 1`:** เนื่องจาก `P₀` ยังไม่ได้เขียนกลับ RAM โปรเซส `P₁` จึงอ่านค่าเก่าได้ `R₁ = 5` แล้วบวกเพิ่มเป็น `R₁ = 6`",
          "**`P₁` รัน `STORE counter, R₁`:** โปรเซส `P₁` เขียนค่า `6` ลง Shared RAM ทำให้ตอนนี้ `counter = 6` แล้ว OS สลับกลับไปให้ `P₀` ทำงานต่อ",
          "**`P₀` กู้คืน `R₀ = 6` และรัน `STORE counter, R₀`:** โปรเซส `P₀` เขียนค่า `6` ทับลง Shared RAM ซ้ำอีกครั้ง ทำให้ผลลัพธ์สุดท้ายจบที่ `counter = 6`",
        ],
        result:
          "แม้ทั้ง `P₀` และ `P₁` จะรัน `counter++` สำเร็จทั้งคู่ แต่ค่าสุดท้ายใน RAM คือ **`counter = 6` แทนที่จะเป็น `7`** — การอัปเดตของโปรเซสหนึ่งสูญหายไปถาวร (Lost Update) เพราะช่วง 3 คำสั่งไม่ได้ถูกป้องกันด้วย Critical Section",
      },
      commonPitfalls: [
        {
          mistake: "คิดว่าคำสั่งบรรทัดเดียวในภาษา C/Python/Java เช่น `counter++` หรือ `balance -= 100` เป็น Atomic อยู่แล้ว",
          explanation:
            "ไม่จริง! ความยาว 1 บรรทัดในภาษาระดับสูงมักคอมไพล์เป็นคำสั่งเครื่อง **3 คำสั่งขึ้นไป** (Read–Modify–Write) จึงสามารถถูกขัดจังหวะกลางคันได้เสมอ เว้นแต่จะใช้ Atomic Type หรือ Lock ครอบไว้ชัดเจน",
        },
        {
          mistake: "จำสับสนระหว่างเงื่อนไข Progress กับ Bounded Waiting",
          explanation:
            "**Progress** รับประกันว่า *ระบบโดยรวม* จะไม่ค้างเมื่อ Critical Section ว่าง (ต้องมีสักโปรเซสได้เข้าในเวลาจำกัด) ส่วน **Bounded Waiting** รับประกันความเป็นธรรมระดับ *รายโปรเซส* ว่าโปรเซสที่ขอเข้าแล้วจะไม่ถูกคนอื่นแซงคิวแบบไร้ขีดจำกัด (กัน Starvation)",
        },
      ],
      sideQuest: {
        triggerLabel: "ยังไม่เก็ต? ปูพื้นฐานเรื่อง CPU Register & Context Switch ตรงนี้",
        title: "Register กับ Shared RAM ต่างกันอย่างไรเวลาสลับโปรเซส?",
        explanation:
          "เวลา OS สลับจาก `P₀` ไป `P₁` (Context Switch) ระบบจะเซฟค่าใน **CPU Registers** ของ `P₀` เก็บไว้ในโครงสร้าง `PCB` ของ `P₀` ทำให้ `R₀` ของ `P₀` กับ `R₁` ของ `P₁` ไม่ปนกัน\n- แต่ **Shared RAM** (`counter`) มีอยู่แค่ก้อนเดียวที่ใช้ร่วมกันทุกโปรเซส\n- ดังนั้นถ้าโปรเซสหนึ่งคำนวณค้างไว้ใน Register แล้วโดนสลับออก ค่าใหม่จะยังไม่สะท้อนบน RAM",
        takeaway: "Register เป็นกระดาษทดส่วนตัว แต่ Shared RAM คือกระดานดำกลางห้อง",
      },
      visual: {
        type: "step_flow",
        title: "Race Condition: Interleaved counter++ Execution",
        subtitle: "กด Play หรือ Next เพื่อดูจังหวะที่ Context Switch ทำให้ค่า counter ถูกเขียนทับ",
        nodes: [
          { id: "p0", label: "Process P₀", role: "R₀ (Register ส่วนตัว)", icon: "terminal" },
          { id: "cpu", label: "CPU / ALU", role: "ประมวลผล + Context Switch", icon: "cpu" },
          { id: "ram", label: "Shared RAM", role: "ตัวแปร counter = 5", icon: "memory-stick" },
          { id: "p1", label: "Process P₁", role: "R₁ (Register ส่วนตัว)", icon: "terminal" },
        ],
        steps: [
          {
            stepNumber: 1,
            activeNodeId: "ram",
            targetNodeId: "p0",
            packetLabel: "LOAD counter=5",
            title: "P₀ อ่านค่าเริ่มต้น (5)",
            description: "`P₀` โหลด `counter = 5` จาก Shared RAM เข้า Register `R₀` เพื่อเตรียมบวกเพิ่ม",
          },
          {
            stepNumber: 2,
            activeNodeId: "p0",
            targetNodeId: "cpu",
            packetLabel: "R₀ = 5 + 1 = 6 (Preempted!)",
            title: "P₀ คำนวณได้ 6 แต่โดน Context Switch ก่อนเซฟ",
            description: "ALU บวกให้ `R₀ = 6` แต่เกิด Timer Interrupt ทำให้ `P₀` ถูกสลับออกก่อนจะได้ `STORE` กลับลง RAM",
          },
          {
            stepNumber: 3,
            activeNodeId: "ram",
            targetNodeId: "p1",
            packetLabel: "LOAD counter=5 (Stale!)",
            title: "P₁ อ่านค่าเก่า (5) จาก RAM",
            description: "เพราะ RAM ยังไม่ถูกอัปเดต `P₁` จึงอ่านค่า `5` ตัวเดิมเข้า `R₁` แล้วบวกเป็น `6`",
          },
          {
            stepNumber: 4,
            activeNodeId: "p1",
            targetNodeId: "ram",
            packetLabel: "STORE counter = 6",
            title: "P₁ เขียนค่า 6 ลง Shared RAM",
            description: "`P₁` ทำงานครบขั้นตอนและบันทึก `counter = 6` ลง RAM เรียบร้อย",
          },
          {
            stepNumber: 5,
            activeNodeId: "p0",
            targetNodeId: "ram",
            packetLabel: "STORE counter = 6 (Overwrite!)",
            title: "P₀ กลับมาเขียน 6 ทับ (Lost Update)",
            description: "`P₀` กลับมาทำคำสั่งสุดท้ายโดยเขียน `R₀ = 6` ทับลง RAM — คำตอบจบที่ `6` แทนที่จะเป็น `7`",
          },
        ],
      },
    },
    {
      id: "m2",
      title: "Peterson's Solution & Hardware Atomic Primitives",
      sourceSlides: [5, 6, 7, 8, 9],
      estimatedMinutes: 8,
      coreContent: {
        summary:
          "การแก้ปัญหา Critical Section มีตั้งแต่แนวทางซอฟต์แวร์ล้วนอย่าง **Peterson's Solution** (สำหรับ 2 โปรเซส) ไปจนถึงคำสั่งระดับฮาร์ดแวร์ที่ทำงานแบบ **Atomic** (แบ่งแยกไม่ได้) อย่าง `test_and_set` และ `compare_and_swap`",
        keyPoints: [
          "**ตัวแปรร่วมใน Peterson's Solution:** ใช้ตัวแปรเพียง 2 ชุดคือ `boolean flag[2]` (แสดงเจตนาว่าโปรเซส `i` พร้อมจะเข้า) และ `int turn` (ระบุว่าถึงตาใครเข้าได้ก่อนเมื่อต้องการเข้าพร้อมกัน)",
          "**ลำดับ Entry Section ของ Peterson's:** โปรเซส `Pᵢ` ต้องสั่ง `flag[i] = true;` ก่อน แล้วค่อยสั่ง `turn = j;` เพื่อสุภาพให้เกียรติอีกฝั่ง จากนั้นวนรอ `while (flag[j] && turn == j);` ก่อนเข้า Critical Section และตั้ง `flag[i] = false;` ใน Exit Section",
          "**ข้อจำกัดบน CPU ยุคใหม่ (Instruction Reordering):** ซีพียูสมัยใหม่มักสลับลำดับคำสั่ง `LOAD`/`STORE` ที่ไม่ขึ้นต่อกันเพื่อเพิ่มความเร็ว ทำให้ Peterson's Solution พังได้หากไม่ใส่ **Memory Barrier** (`mfence`) บังคับลำดับการมองเห็นในหน่วยความจำ",
          "**Hardware Atomic `test_and_set(target)`:** คำสั่งระดับฮาร์ดแวร์ที่อ่านค่าเดิมของ `*target` คืนกลับมา *พร้อมกับ* ตั้งค่า `*target = true` ภายในขั้นตอนเดียวที่ไม่มีใครแทรกได้ ทำให้เขียน Spinlock ได้สั้นและแม่นยำ",
          "**Hardware Atomic `compare_and_swap(value, expected, new_value)` (CAS):** เปรียบเทียบว่า `*value == expected` หรือไม่ ถ้าตรงกันจึงสลับค่าเป็น `new_value` และคืนค่าเดิมกลับมาทั้งหมดแบบ Atomic ใช้เป็นรากฐานของ Lock และ Lock-Free Data Structures",
        ],
      },
      extraContent: {
        gapIdentified:
          "สไลด์แสดงโค้ด Peterson's Solution ที่ทั้งสองฝั่งต่างยกสิทธิ์ turn ให้อีกฝ่าย แต่ไม่ได้อธิบายว่าเมื่อทั้งคู่เรียกพร้อมกัน ทำไมถึงไม่ติด Deadlock หรือเข้าไปพร้อมกันทั้งสองคน",
        explanation:
          "กุญแจอยู่ที่ `turn` เป็นตัวแปรเดี่ยวที่เก็บค่าได้แค่ `0` หรือ `1` อย่างใดอย่างหนึ่งเท่านั้น แม้ทั้ง `P₀` และ `P₁` จะตั้ง `flag = true` พร้อมกันและต่างคนต่างเขียน `turn` ทับกัน คนที่เขียน **ทีหลังสุด** จะเป็นผู้แพ้ในรอบนั้นและต้องรอ ส่วนคนที่เขียนก่อนจะหลุดจาก `while` เข้าไปทำงานทันที",
        analogy:
          "เหมือนคนสองคนเดินมาถึงประตูพร้อมกันแล้วต่างพูดว่า 'เชิญคุณก่อนครับ' ใครพูดประโยคนี้จบทีหลังจะหยุดรอให้คนแรกเดินผ่านประตูไปก่อน ไม่มีทางเบียดชนกันหรือยืนเกรงใจกันจนค้าง",
      },
      detailedExplanation: [
        "คำตอบว่าทำไมการที่ทั้ง `P₀` และ `P₁` ต่างเขียนยกสิทธิ์ `turn` ให้อีกฝั่งจึง **ไม่มีทางเข้าพร้อมกันและไม่มีทางค้าง** คือคุณสมบัติความเด็ดขาดของตัวแปร `turn`: ถึงแม้ทั้งคู่จะผ่านบรรทัด `flag[0] = true` และ `flag[1] = true` เข้ามาพร้อมกัน แต่คำสั่งเขียนค่า `turn = 1` (โดย `P₀`) กับ `turn = 0` (โดย `P₁`) จะต้องมีคำสั่งใดคำสั่งหนึ่งลงหน่วยความจำ **ทีหลังสุด** เสมอ ค่าสุดท้ายของ `turn` จึงเป็นได้แค่ `0` หรือ `1` เพียงค่าเดียว — หากจบที่ `turn == 1` เงื่อนไขรอของ `P₁` (`flag[0] && turn == 0`) จะเป็นเท็จทันที ทำให้ `P₁` เข้า Critical Section ได้คนเดียว ส่วน `P₀` ต้องรอจนกว่า `P₁` จะออกและปลด `flag[1] = false`",
        "อย่างไรก็ตาม บนสถาปัตยกรรม Multi-Core ยุคใหม่ (เช่น x86 Store Buffer หรือ ARM Weak Memory Model) ฮาร์ดแวร์อาจหน่วงการเขียน `flag[i] = true` ไว้ใน Store Buffer ของคอร์ตัวเอง แล้วรีบอ่าน `flag[j]` จาก RAM ล่วงหน้า ทำให้ทั้งสองคอร์เห็น `flag` ของอีกฝ่ายเป็น `false` และหลุดเข้าไปพร้อมกันได้ จึงจำเป็นต้องใช้ **Memory Barrier** หรือยกระดับไปใช้คำสั่งฮาร์ดแวร์ที่รับประกัน Atomicity โดยตรง",
        "คำสั่งฮาร์ดแวร์อย่าง **`compare_and_swap` (CAS)** แก้ปัญหานี้ที่ต้นเหตุด้วยการล็อก Cache Line (ผ่านโปรโตคอล MESI/Cache Coherency) หรือ Memory Bus ชั่วเสี้ยวนาโนวินาที ทำให้การอ่าน-เทียบ-เขียนจบลงเป็นหน่วยเดียว ใครทำ CAS จาก `0 → 1` สำเร็จก่อนจะได้ Lock ไปทันที ส่วนเธรดที่มาช้ากว่าแม้เพียง 1 cycle จะได้ค่าเดิมเป็น `1` กลับมาและรู้ตัวว่าต้องรอ",
      ],
      workedExample: {
        title: "ไล่ค่า flag[] และ turn ใน Peterson's Solution เมื่อ P₀ และ P₁ ขอเข้าพร้อมกัน",
        scenario:
          "เริ่มต้น `flag = [false, false]`, `turn = 0` สมมติทั้ง `P₀` และ `P₁` พยายามเข้า Critical Section พร้อมกัน โดย `P₀` เขียน `turn = 1` ทีหลัง `P₁` เล็กน้อย ลองตรวจเงื่อนไข `while` ของทั้งสองโปรเซสทีละขั้น",
        steps: [
          "**`P₀` รัน `flag[0] = true` และ `P₁` รัน `flag[1] = true`:** ตอนนี้ `flag = [true, true]` (ทั้งสองฝั่งประกาศเจตนาว่าอยากเข้า Critical Section)",
          "**`P₁` รัน `turn = 0` ก่อน แล้ว `P₀` รัน `turn = 1` ทับทีหลัง:** ค่าสุดท้ายในหน่วยความจำจึงเป็น **`turn = 1`**",
          "**`P₁` ตรวจสอบเงื่อนไขรอ `while (flag[0] && turn == 0)`:** แทนค่าจะได้ `(true && 1 == 0)` = `false`! ดังนั้น `P₁` **หลุดจากลูปและเข้า Critical Section ได้ทันที**",
          "**`P₀` ตรวจสอบเงื่อนไขรอ `while (flag[1] && turn == 1)`:** แทนค่าจะได้ `(true && 1 == 1)` = `true`! ดังนั้น `P₀` **ต้องวนรอหน้าประตู** (รับประกัน Mutual Exclusion 100%)",
          "**`P₁` ทำงานเสร็จและรัน Exit Section `flag[1] = false`:** ทันทีที่ `flag[1]` เป็น `false` ลูป `while` ของ `P₀` กลายเป็น `(false && true)` = `false` ทำให้ `P₀` เข้าต่อได้ทันที (รับประกัน Progress & Bounded Waiting)",
        ],
        result:
          "เมื่อทั้งคู่ชนกันที่ Entry Section จะมีเพียง **`P₁` เข้าได้ก่อนคนเดียว** เพราะ `turn` จบที่ `1` และทันทีที่ `P₁` ตั้ง `flag[1] = false` โปรเซส `P₀` ก็จะได้เข้าเป็นลำดับถัดไปโดยไม่โดนแซงซ้ำ",
      },
      commonPitfalls: [
        {
          mistake: "สลับลำดับใน Peterson's Solution เป็น `turn = j;` ก่อนแล้วค่อย `flag[i] = true;`",
          explanation:
            "พังทันที! เพราะถ้า `P₀` ตั้ง `turn = 1` แต่ยังไม่ได้ตั้ง `flag[0] = true` แล้วโดนสลับให้ `P₁` รัน `P₁` จะเห็น `flag[0] == false` แล้วเข้า Critical Section ไปเลย พอ `P₀` กลับมาตั้ง `flag[0] = true` และเช็ก `while` ก็อาจจะหลุดเข้าไปชนกันในบางจังหวะได้ ต้องตั้ง `flag[i] = true` ก่อนเสมอ!",
        },
        {
          mistake: "คิดว่าแค่ใช้ `test_and_set` หรือ `CAS` ธรรมดาจะรับประกัน Bounded Waiting อัตโนมัติ",
          explanation:
            "คำสั่ง `while (test_and_set(&lock));` แบบพื้นฐานรับประกันแค่ **Mutual Exclusion** และ **Progress** แต่ **ไม่รับประกัน Bounded Waiting** เพราะเมื่อ Lock ว่าง เธรดที่มาใหม่สามารถแย่ง CAS ชนะเธรดที่รออยู่ก่อนได้ตลอดเวลา (ต้องเสริม `waiting[n]` array เพื่อส่งต่อคิวแบบวนรอบหากต้องการ Bounded Waiting)",
        },
      ],
      visual: {
        type: "step_flow",
        title: "Atomic Compare-and-Swap (CAS) Lock Acquisition",
        subtitle: "ดูวิธีที่ฮาร์ดแวร์ล็อก Memory Bus ชั่วขณะเพื่อให้มีเพียง 1 เธรดที่ได้สิทธิ์",
        nodes: [
          { id: "t0", label: "Thread T₀", role: "ขอ CAS(lock, 0, 1)", icon: "cpu" },
          { id: "bus", label: "Atomic Bus", role: "MESI Cache Lock", icon: "lock" },
          { id: "word", label: "Lock Word", role: "ค่าเริ่มต้น = 0 (ว่าง)", icon: "memory-stick" },
          { id: "t1", label: "Thread T₁", role: "ขอ CAS(lock, 0, 1)", icon: "timer" },
        ],
        steps: [
          {
            stepNumber: 1,
            activeNodeId: "t0",
            targetNodeId: "word",
            packetLabel: "CAS(expected=0, new=1)",
            title: "T₀ ยิงคำสั่ง CAS ผ่าน Atomic Bus",
            description: "`T₀` ตรวจว่า `lock == 0` และเปลี่ยนเป็น `1` ในขั้นตอนเดียวที่ถูกคุ้มครองโดยฮาร์ดแวร์",
          },
          {
            stepNumber: 2,
            activeNodeId: "word",
            targetNodeId: "t0",
            packetLabel: "returns 0 (Lock Acquired!)",
            title: "T₀ ได้ค่าเดิม = 0 → เข้า Critical Section",
            description: "ค่า `Lock Word` เปลี่ยนเป็น `1` เรียบร้อย `T₀` รู้ว่าตนเองเป็นผู้ชนะและเข้าทำงานทันที",
          },
          {
            stepNumber: 3,
            activeNodeId: "t1",
            targetNodeId: "word",
            packetLabel: "CAS(expected=0, new=1)",
            title: "T₁ พยายามแย่ง Lock ด้วย CAS",
            description: "`T₁` ส่งคำสั่ง CAS เพื่อหวังสลับ `0 → 1` แต่ค่าใน `Lock Word` เป็น `1` อยู่แล้ว",
          },
          {
            stepNumber: 4,
            activeNodeId: "word",
            targetNodeId: "t1",
            packetLabel: "returns 1 (Retry / Spin)",
            title: "T₁ ได้ค่าเดิม = 1 → ต้องรอจนกว่า T₀ จะปล่อย",
            description: "ฮาร์ดแวร์ไม่แก้ไขค่า `Lock Word` และคืน `1` กลับให้ `T₁` เพื่อให้รอจนกว่า `T₀` จะตั้ง `lock = 0`",
          },
        ],
      },
    },
    {
      id: "m3",
      title: "Spinlocks vs Blocking Mutexes & Semaphores",
      sourceSlides: [10, 11, 12, 13, 14],
      estimatedMinutes: 7,
      coreContent: {
        summary:
          "ระดับแอปพลิเคชันและเคอร์เนลมักไม่ใช้คำสั่งฮาร์ดแวร์ดิบๆ แต่ครอบเป็นเครื่องมือระดับสูงขึ้น ได้แก่ **Mutex Lock** (แบบ Spinlock หรือ Blocking) และ **Semaphore** (`wait()` / `signal()`)",
        keyPoints: [
          "**Mutex Lock (`acquire` / `release`):** กลไกแบบล็อกเปิด-ปิดที่ง่ายที่สุด ใช้ตัวแปรบูลีน `available` เธรดที่ถือล็อกอยู่ต้องเป็นผู้เรียก `release()` เอง (แนวคิด Ownership) เพื่อคืนสิทธิ์ให้เธรดอื่น",
          "**Spinlock (Busy Waiting):** รูปแบบที่เธรดวนเช็กลูป `while (!available);` บน CPU ตลอดเวลาที่รอ ไม่ยอมหลับ (No Context Switch) ทำให้ตอบสนองทันทีที่ล็อกว่างแต่กินรอบ CPU เปล่าขณะรอ",
          "**Counting Semaphore:** ใช้ตัวแปรจำนวนเต็ม `S` แทนจำนวนทรัพยากรที่มีจำกัด (เช่น `S = 3` สำหรับ 3 connection) โดย `wait(S)` ลดค่าลง 1 และ `signal(S)` เพิ่มค่าขึ้น 1 แบบ Atomic",
          "**Binary Semaphore:** Semaphore ที่มีค่าได้เพียง `0` กับ `1` ทำงานคล้าย Mutex แต่ไม่มีเจ้าของตายตัว (เธรดหนึ่งสามารถสั่ง `wait()` แล้วให้อีกเธรดมาสั่ง `signal()` เพื่อส่งสัญญาณข้ามเธรดได้)",
          "**Blocking Semaphore (`block()` & `wakeup()`):** แทนที่จะวนลูปกิน CPU เมื่อ `S < 0` เธรดจะถูกย้ายเข้า **Waiting Queue** แล้วเรียก `block()` หลับรอ และจะถูกปลุกกลับเข้า Ready Queue ด้วย `wakeup()` เมื่อมีเธรดอื่นเรียก `signal()`",
        ],
      },
      extraContent: {
        gapIdentified:
          "สไลด์ตำหนิว่า Busy Waiting ของ Spinlock สิ้นเปลือง CPU แต่กลับบอกว่า Linux/OS Kernel นิยมใช้ Spinlock มาก — ตกลงเมื่อไหร่ Spinlock ถึงเร็วกว่า Blocking Mutex?",
        explanation:
          "การสั่งเธรดหลับแล้วปลุกขึ้นมาใหม่ต้องเสียต้นทุน **2 Context Switches** (เซฟ PCB + ล้าง Cache/TLB + ปลุกกลับ) ดังนั้นบนเครื่อง Multi-Core หาก Critical Section สั้นมากจนเวลารอล็อกน้อยกว่าเวลาทำ Context Switch 2 รอบ การหมุนรอ (Spin) สั้นๆ จะเร็วกว่าการหลับแล้วตื่นมาก",
        analogy:
          "เหมือนรอเพื่อนหยิบของในรถแค่ 10 วินาที ยืนรอข้างรถ (Spinlock) เร็วกว่าเดินกลับขึ้นตึกไปนั่งรอแล้วค่อยลงมาใหม่ (Blocking Mutex) แต่ถ้ารอเพื่อนประชุม 1 ชั่วโมง ยืนรอหน้าห้องจะเสียเวลาเปล่ามหาศาล",
      },
      detailedExplanation: [
        "เหตุผลที่เคอร์เนลของ OS ยุคใหม่ยังคงใช้ **Spinlock** ทั้งที่มันเผา CPU รอ อยู่ที่สมการความคุ้มทุนระหว่าง **เวลาที่ถือ Lock (`T_hold`)** กับ **ต้นทุนของ Context Switch 2 ครั้ง (`2 × T_cs`)**: เมื่อเธรดหนึ่งถูก `block()` ลง Waiting Queue ระบบต้องสลับเข้า Kernel Mode, เซฟ Registers, เลือกเธรดใหม่, ก่อให้เกิด CPU Cache/TLB miss แล้วพอ Lock ว่างก็ต้องทำซ้ำอีกรอบเพื่อปลุกกลับมา รวมแล้วอาจใช้เวลาหลายไมโครวินาที ดังนั้นบนเครื่อง **Multi-Core** หาก Critical Section แก้ไขแค่ pointer 2–3 ตัวที่ใช้เวลาไม่ถึง 100 นาโนวินาที การให้คอร์ที่สองหมุนรอ (Spin) แป๊บเดียวจึงเร็วกว่าและประหยัด overhead กว่าการสั่งหลับอย่างชัดเจน",
        "กลับกัน บนเครื่อง **Single-Core CPU** (หรือเมื่อต้องรอล็อกนานๆ เช่น รอ I/O Disk/Network) Spinlock กลายเป็นหายนะ เพราะขณะที่เธรดที่รอหมุนกิน CPU อยู่ 100% เธรดที่ถือ Lock อยู่ก็ไม่สามารถขึ้นมาวิ่งเพื่อปล่อย Lock ได้จนกว่าจะหมด time quantum เต็มรอบ ทำให้เสียเวลาเปล่าและอาจก่อให้เกิด Deadlock ได้หากเธรดที่รอดันมี Priority สูงกว่าผู้ถือ Lock",
        "สำหรับ **Blocking Semaphore** นิยมใช้เทคนิคเก็บค่า `S` ติดลบได้เพื่อบอกจำนวนคนที่รออยู่ในคิวโดยตรง เช่น หาก `S = -2` แปลว่าทรัพยากรหมดแล้วและมีเธรดกำลังหลับรออยู่ใน Waiting Queue จำนวน 2 เธรดพอดี และเพื่อไม่ให้โค้ดภายใน `wait()` กับ `signal()` เองเกิด Race Condition ตัวเคอร์เนลมักใช้ Spinlock สั้นๆ ครอบเฉพาะช่วง 5–10 บรรทัดที่แก้ไขตัวแปร `S` และคิวของ Semaphore อีกชั้นหนึ่ง",
      ],
      workedExample: {
        title: "ไล่ค่า Counting Semaphore (S = 3) และ Waiting Queue กับ 5 เธรด",
        scenario:
          "ระบบมี Database Connection Pool จำกัดไว้ **3 ช่อง** จึงสร้าง Blocking Counting Semaphore `S = 3` (นิยาม `wait(S)`: ลด `S--` ก่อน ถ้า `S < 0` ให้เข้า Waiting Queue แล้ว `block()`; นิยาม `signal(S)`: เพิ่ม `S++` ก่อน ถ้า `S <= 0` ให้ดึง 1 เธรดจากคิวมา `wakeup()`) มีเธรด `T₁, T₂, T₃, T₄, T₅` เรียก `wait(S)` ตามลำดับ จากนั้น `T₁` เรียก `signal(S)`",
        steps: [
          "**`T₁`, `T₂`, `T₃` เรียก `wait(S)` ตามลำดับ:** ค่า `S` ลดจาก `3 → 2 → 1 → 0` ทุกครั้งยังคง `S >= 0` ดังนั้นทั้ง 3 เธรดได้ Connection ไปใช้งานทันที (Waiting Queue = `[]`)",
          "**`T₄` เรียก `wait(S)`:** ลดค่า `S` จาก `0 → -1` เนื่องจาก `-1 < 0` ระบบจึงนำ `T₄` เข้าคิวและสั่ง `block()` (Waiting Queue = `[T₄]`)",
          "**`T₅` เรียก `wait(S)`:** ลดค่า `S` จาก `-1 → -2` เนื่องจาก `-2 < 0` ระบบจึงนำ `T₅` เข้าคิวและสั่ง `block()` (Waiting Queue = `[T₄, T₅]` — สังเกตว่า `|S| = 2` เท่ากับจำนวนคนรอพอดี)",
          "**`T₁` ใช้งานเสร็จแล้วเรียก `signal(S)`:** เพิ่มค่า `S` จาก `-2 → -1` เนื่องจาก `-1 <= 0` แปลว่ายังมีคนรออยู่ในคิว ระบบจึงดึงหัวคิว **`T₄`** ออกมาเรียก `wakeup(T₄)` (Waiting Queue เหลือ `[T₅]`)",
        ],
        result:
          "หลัง `T₁` คืนสิทธิ์: ค่า Semaphore อยู่ที่ **`S = -1`**, เธรดที่ใช้งานอยู่คือ `{T₂, T₃, T₄}` (ครบ 3 ช่องพอดี) และมีเพียง **`T₅`** ที่หลับรอใน Waiting Queue โดยไม่กินรอบ CPU แม้แต่นิดเดียว",
      },
      commonPitfalls: [
        {
          mistake: "เข้าใจว่า Binary Semaphore กับ Mutex เหมือนกัน 100% ใช้แทนกันได้ทุกกรณี",
          explanation:
            "ต่างกันตรง **Ownership (ความเป็นเจ้าของ)**: Mutex ถูกออกแบบให้ *ผู้ที่ `acquire()` ต้องเป็นผู้ `release()` เท่านั้น* (ทำให้ OS ทำ Priority Inheritance แก้ปัญหา Priority Inversion ได้) ส่วน Binary Semaphore ไม่มีเจ้าของ จึงเหมาะใช้ส่งสัญญาณสั่งลำดับการทำงานระหว่างเธรด เช่น ให้ `T₂` รอจนกว่า `T₁` จะสั่ง `signal()`",
        },
        {
          mistake: "เผลอ `return` ออกจากฟังก์ชันก่อนถึง `release()` / `signal()` เมื่อเกิด Error",
          explanation:
            "หากโค้ดใน Critical Section โยน Exception หรือมี `if (err) return;` โดยไม่ปลดล็อก เธรดอื่นทั้งหมดที่มาเรียก `acquire()` จะค้างตายถาวร (Permanent Deadlock) ในภาษาจริงจึงต้องใช้ RAII (`std::lock_guard`), `try/finally`, หรือ `defer unlock()` เสมอ",
        },
      ],
      visual: {
        type: "compare_matrix",
        title: "Spinlock (Busy-Wait) vs Blocking Mutex / Semaphore",
        subtitle: "คลิกแต่ละมิติเพื่อดู Trade-off ว่าควรเลือกใช้กลไกใดในสถานการณ์จริง",
        leftItem: { name: "Spinlock", tagline: "Busy-wait loop on CPU", accent: "amber" },
        rightItem: { name: "Blocking Mutex / Semaphore", tagline: "Sleep in Waiting Queue", accent: "indigo" },
        dimensions: [
          {
            id: "mech",
            label: "Wait Mechanism",
            leftValue: "วนลูปเช็ก Lock บน CPU ต่อเนื่องไม่ยอมหลับ",
            rightValue: "ย้ายเธรดเข้า Waiting Queue (`block()`) แล้วคืน CPU ให้คนอื่น",
            tradeoffNote: "Spinlock แลก CPU cycles เพื่อไม่ต้องสลับ Context ส่วน Blocking คืน CPU ให้ระบบทันที",
            winner: "right",
          },
          {
            id: "short",
            label: "Short Critical Section",
            leftValue: "เร็วมาก (ไม่ต้องเสีย 2 Context Switches)",
            rightValue: "ช้ากว่าเมื่อถือล็อกสั้นระดับนาโนวินาที เพราะเสียค่าหลับ-ตื่น",
            tradeoffNote: "บน Multi-Core ถ้า `T_hold < 2 × Context Switch` Spinlock ชนะขาด",
            winner: "left",
          },
          {
            id: "long",
            label: "Long / I/O Critical Section",
            leftValue: "สิ้นเปลือง CPU 100% ตลอดเวลาที่รอ",
            rightValue: "ประหยัด CPU มาก เธรดอื่นรันงานต่อได้เต็มที่",
            tradeoffNote: "ห้ามใช้ Spinlock ครอบงานที่รอ Disk/Network หรือหลับได้เด็ดขาด",
            winner: "right",
          },
          {
            id: "core",
            label: "Single-Core Safety",
            leftValue: "อันตราย — กินรอบจนหมด quantum กว่าเจ้าของล็อกจะได้รัน",
            rightValue: "ปลอดภัย — ยอมสลับคอร์ให้เจ้าของล็อกมารันปล่อยสิทธิ์ทันที",
            tradeoffNote: "Spinlock แทบไม่เคยถูกใช้แบบโดดๆ บนระบบ Single-Core",
            winner: "right",
          },
          {
            id: "use",
            label: "Best Use Case",
            leftValue: "OS Kernel locks ที่สั้นมากบนเครื่อง Multi-Core",
            rightValue: "แอปพลิเคชันทั่วไป, Connection Pool, Producer-Consumer",
            tradeoffNote: "ระบบจริงจำนวนมากใช้ Adaptive Mutex (หมุนรอสั้นๆ ก่อน ถ้าไม่ว่างค่อยหลับ)",
            winner: "tie",
          },
        ],
      },
    },
    {
      id: "m4",
      title: "Bounded-Buffer Architecture & Deadlock Traps",
      sourceSlides: [15, 16, 17, 18],
      estimatedMinutes: 8,
      coreContent: {
        summary:
          "ปัญหา **Bounded-Buffer (Producer–Consumer)** เป็นต้นแบบการใช้ Semaphore หลายตัวร่วมกันเพื่อคุมทั้ง Mutual Exclusion และการนับจำนวนช่องว่าง/ช่องเต็ม ซึ่งถ้าวางลำดับ `wait()` ผิดเพียงนิดเดียวจะเกิด **Deadlock** ทันที",
        keyPoints: [
          "**Semaphore ทั้ง 3 ตัวของ Bounded-Buffer:** กำหนดบัฟเฟอร์ขนาด `N` ช่อง โดยใช้ `mutex = 1` (กันไม่ให้แก้ Buffer พร้อมกัน), `empty = N` (นับจำนวนช่องว่างที่ Producer ใส่ได้) และ `full = 0` (นับจำนวนข้อมูลที่ Consumer หยิบได้)",
          "**ลำดับโค้ดของ Producer:** เรียก `wait(empty)` (จองช่องว่างก่อน) → `wait(mutex)` (เข้าล็อกบัฟเฟอร์) → ใส่ข้อมูลลง Buffer → `signal(mutex)` → `signal(full)` (แจ้งว่ามีของเพิ่ม 1 ชิ้น)",
          "**ลำดับโค้ดของ Consumer:** เรียก `wait(full)` (รอจนมีของก่อน) → `wait(mutex)` (เข้าล็อกบัฟเฟอร์) → ดึงข้อมูลออกจาก Buffer → `signal(mutex)` → `signal(empty)` (แจ้งว่ามีช่องว่างเพิ่ม 1 ช่อง)",
          "**Liveness Hazards — Deadlock & Starvation:** **Deadlock** คือภาวะที่โปรเซสตั้งแต่ 2 ตัวขึ้นไปรอสัญญาณจากอีกฝ่ายที่ติดค้างอยู่เช่นกันจนไม่มีใครไปต่อได้ ส่วน **Starvation** คือการติดอยู่ในคิวรอ Semaphore ตลอดกาล (เช่น คิวแบบ LIFO)",
          "**Priority Inversion:** ปัญหาที่โปรเซส Priority สูง (`H`) ต้องรอ Lock ที่โปรเซส Priority ต่ำ (`L`) ถืออยู่ แต่ `L` ดันถูกโปรเซสระดับกลาง (`M`) แย่ง CPU ไปเรื่อยๆ แก้ได้ด้วย **Priority-Inheritance Protocol** (ยก Priority ของ `L` ขึ้นชั่วคราวเท่า `H`)",
        ],
      },
      extraContent: {
        gapIdentified:
          "สไลด์ย้ำว่าต้องเรียก wait(empty) ก่อน wait(mutex) ห้ามสลับกัน แต่ไม่ได้ไล่ให้ดูว่าถ้าเผลอสลับเป็น wait(mutex) ก่อนจะเกิด Deadlock ขึ้นมาทีละจังหวะอย่างไร",
        explanation:
          "หากบัฟเฟอร์เต็มอยู่แล้ว (`empty = 0`) แล้ว Producer ดันถือ `mutex` เข้าไปก่อนจะเรียก `wait(empty)` ตัว Producer จะหลับคา `empty` **ทั้งที่ยังกอดกุญแจ `mutex` เอาไว้ในมือ** ทำให้ Consumer ที่กำลังจะเข้ามาหยิบของออกเพื่อช่วย `signal(empty)` ติดค้างหน้า `wait(mutex)` ไปด้วย เกิดวงจรต่างคนต่างรอ (Circular Wait) จนตายทั้งคู่",
        analogy:
          "เหมือนคนส่งของล็อกประตูห้องเก็บของจากข้างในแล้วพบว่าชั้นวางเต็ม จึงนั่งรออยู่ในห้องให้คนมาหยิบของออก — แต่คนที่จะมาหยิบของก็เปิดประตูเข้ามาไม่ได้เพราะคนส่งของล็อกกุญแจไว้เอง!",
      },
      detailedExplanation: [
        "ลองไล่จังหวะการเกิด Deadlock ทันทีที่คุณสลับลำดับเป็น `wait(mutex)` ก่อน `wait(empty)`: สมมติบัฟเฟอร์เต็มความจุแล้ว (`empty = 0`, `full = N`) Producer ตัวใหม่เข้ามาสั่ง `wait(mutex)` สำเร็จ (`mutex` กลายเป็น `0`) จากนั้นบรรทัดถัดไปสั่ง `wait(empty)` แต่เพราะ `empty == 0` ระบบจึงสั่ง `block()` ให้ Producer หลับรอในคิวของ `empty` **โดยไม่เคยได้รัน `signal(mutex)`** เลย! ทีนี้ Consumer เข้ามาหวังจะช่วยหยิบของออกเพื่อปลดล็อกช่องว่าง มันผ่าน `wait(full)` ได้ แต่พอถึงบรรทัด `wait(mutex)` กลับต้องหลับรอเพราะ Producer กอด `mutex` ค้างไว้อยู่ — Producer รอ Consumer ปลด `empty`, Consumer รอ Producer ปลด `mutex` จึงค้างตาย (Deadlock) ไปตลอดกาล",
        "กฎทองในการออกแบบโค้ดที่ต้องถือหลาย Semaphore พร้อมกันคือ **Acquire Resource Counting Semaphore (`empty`/`full`) ก่อน Mutual Exclusion Lock (`mutex`) เสมอ** เพราะการถือ `mutex` ควรสั้นที่สุดเท่าที่จำเป็นต่อการแตะตัวแปร Buffer เท่านั้น ไม่ควรถือ `mutex` ค้างไว้ระหว่างที่ต้องหลับรอเงื่อนไขภายนอก ส่วนฝั่ง `signal()` สามารถสลับลำดับ `signal(mutex)` กับ `signal(full)` ได้โดยไม่เกิด Deadlock (แต่ปล่อย `mutex` ก่อนช่วยลดการแย่งล็อกได้ดีกว่าเล็กน้อย)",
        "นอกจาก Deadlock แล้ว ในระบบ Real-Time ยังต้องระวัง **Priority Inversion** ซึ่งเป็นบั๊กจริงที่เคยทำให้ยานสำรวจดาวอังคาร **Mars Pathfinder** รีเซ็ตตัวเองซ้ำๆ: เมื่อเธรด `L` ถือ Mutex อยู่แล้วโดนเธรด `M` แย่ง CPU เธรดสำคัญสุดอย่าง `H` ก็พลอยค้างไปด้วย ทางแก้มาตรฐานในเคอร์เนลคือ **Priority Inheritance** ที่ชั่วคราวยกระดับ `L` ให้เท่า `H` เพื่อให้ `L` รีบวิ่งจนจบและปล่อย Mutex ทันที",
      ],
      workedExample: {
        title: "ไล่สถานะ Semaphore (mutex, empty, full) ใน Bounded-Buffer ขนาด N = 2",
        scenario:
          "กำหนด Circular Buffer ขนาด **`N = 2`** เริ่มต้นด้วย `mutex = 1`, `empty = 2`, `full = 0`, `Buffer = []` ลองไล่ค่าตัวแปรทุกตัวผ่านเหตุการณ์ 4 ขั้นตอนต่อเนื่อง: Producer ผลิต `A`, Producer ผลิต `B`, Producer ผลิต `C` (บัฟเฟอร์เต็ม), และ Consumer ดึง `A` ออก",
        steps: [
          "**Producer ผลิต `A`:** เรียก `wait(empty)` (`empty: 2→1`) → `wait(mutex)` (`mutex: 1→0`) → ใส่ `A` (`Buffer = [A]`) → `signal(mutex)` (`mutex: 0→1`) → `signal(full)` (`full: 0→1`)",
          "**Producer ผลิต `B`:** เรียก `wait(empty)` (`empty: 1→0`) → `wait(mutex)` (`mutex: 1→0`) → ใส่ `B` (`Buffer = [A, B]`) → `signal(mutex)` (`mutex: 0→1`) → `signal(full)` (`full: 1→2`)",
          "**Producer พยายามผลิต `C` (Buffer เต็ม):** เรียก `wait(empty)` เป็นอันดับแรก → `empty` ลดเป็น `-1` จึงถูก `block()` ทันที! **จุดสำคัญ:** `mutex` ยังคงเป็น `1` (ไม่ได้ถูกถือค้างไว้)",
          "**Consumer ดึง `A` ออก:** เรียก `wait(full)` (`full: 2→1`) → `wait(mutex)` (`mutex: 1→0` ผ่านฉลุยเพราะ Producer ไม่ได้กอดไว้!) → หยิบ `A` (`Buffer = [B]`) → `signal(mutex)` (`mutex: 0→1`) → `signal(empty)` (`empty: -1→0` พร้อมปลุก Producer ที่รอส่ง `C` ขึ้นมาทำงานต่อได้ทันที)",
        ],
        result:
          "หลังจบทั้ง 4 ขั้น: ค่าที่ถูกต้องคือ **`mutex = 1`, `empty = 0`, `full = 1`** (พร้อม Producer ที่เพิ่งตื่นมาเตรียมใส่ `C`) — สังเกตว่า `empty + full` ในสภาวะปกติจะเท่ากับ `N = 2` เสมอ และไม่เกิด Deadlock เพราะ `mutex` ไม่เคยถูกถือค้างข้ามการหลับ",
      },
      commonPitfalls: [
        {
          mistake: "สลับลำดับเป็น `wait(mutex)` ก่อน `wait(empty)` หรือ `wait(full)`",
          explanation:
            "เป็นกับดักข้อสอบ OS ยอดฮิต! การถือ `mutex` ก่อนเช็ก `empty`/`full` จะทำให้เกิด **Deadlock ทันที** เมื่อบัฟเฟอร์เต็ม (ฝั่ง Producer) หรือเมื่อบัฟเฟอร์ว่าง (ฝั่ง Consumer) เพราะฝ่ายที่หลับยังกอด `mutex` ไว้ไม่ยอมปล่อย",
        },
        {
          mistake: "คิดว่าการสลับลำดับ `signal(mutex)` กับ `signal(full)` ทำให้เกิด Deadlock เหมือนฝั่ง `wait()`",
          explanation:
            "ไม่ทำให้เกิด Deadlock! เพราะ `signal()` ไม่เคยสั่งเธรดให้หลับ (Non-blocking) แต่อย่างไรก็ตาม การเรียก `signal(mutex)` ก่อน `signal(full)` ยังคงเป็นแนวปฏิบัติที่ดีกว่า เพราะหาก Consumer ถูกปลุกขึ้นมาทันทีจะได้ไม่วิ่งไปชน `mutex` ที่ยังล็อกอยู่",
        },
      ],
      sideQuest: {
        triggerLabel: "ยังไม่เก็ต? ปูพื้นฐาน 4 เงื่อนไขของ Deadlock (Coffman Conditions) ตรงนี้",
        title: "Deadlock เกิดขึ้นได้เมื่อครบ 4 เงื่อนไขอะไรบ้าง?",
        explanation:
          "Deadlock จะเกิดขึ้นได้ก็ต่อเมื่อมีครบทั้ง 4 ข้อพร้อมกัน:\n- **Mutual Exclusion:** ทรัพยากรใช้ได้ทีละคน (เช่น `mutex`)\n- **Hold and Wait:** ถือของอย่างหนึ่งไว้ในมือแล้วรอของอีกอย่าง (เช่น ถือ `mutex` แล้วรอ `empty`)\n- **No Preemption:** บังคับยึดล็อกคืนกลางคันไม่ได้\n- **Circular Wait:** รอวนเป็นวงกลม (`Producer → Consumer → Producer`)",
        takeaway: "การเรียก wait(empty) ก่อน wait(mutex) คือการทำลายเงื่อนไข Hold and Wait ตั้งแต่ต้น",
      },
      visual: {
        type: "interactive_diagram",
        title: "Bounded-Buffer Synchronization Architecture",
        subtitle: "คลิกแต่ละโหนดเพื่อดูลำดับการเรียก wait / signal ที่ปลอดภัยจาก Deadlock",
        layerLabels: {
          top: "Worker Threads",
          middle: "Sync Semaphores",
          bottom: "Shared Memory",
        },
        nodes: [
          {
            id: "producer",
            label: "Producer Thread",
            layer: "top",
            summary: "สร้างข้อมูลใส่ Buffer",
            detail:
              "ต้องเรียก `wait(empty)` ก่อนแล้วค่อย `wait(mutex)` เพื่อหลีกเลี่ยง Deadlock จากนั้นจึงเขียนข้อมูลลง Circular Buffer แล้วปล่อย `signal(mutex)` + `signal(full)`",
            connectsTo: [
              { targetId: "sem_empty", relationLabel: "1. wait(empty)" },
              { targetId: "sem_mutex", relationLabel: "2. wait/signal" },
              { targetId: "sem_full", relationLabel: "4. signal(full)" },
            ],
          },
          {
            id: "consumer",
            label: "Consumer Thread",
            layer: "top",
            summary: "ดึงข้อมูลไปประมวลผล",
            detail:
              "ต้องเรียก `wait(full)` ก่อนแล้วค่อย `wait(mutex)` จากนั้นดึงข้อมูลออกจาก Circular Buffer แล้วปล่อย `signal(mutex)` + `signal(empty)` เพื่อปลุก Producer",
            connectsTo: [
              { targetId: "sem_full", relationLabel: "1. wait(full)" },
              { targetId: "sem_mutex", relationLabel: "2. wait/signal" },
              { targetId: "sem_empty", relationLabel: "4. signal(empty)" },
            ],
          },
          {
            id: "sem_empty",
            label: "empty (Count = N)",
            layer: "middle",
            summary: "นับช่องว่างที่เหลือ",
            detail:
              "เริ่มต้นเท่ากับขนาดบัฟเฟอร์ `N` คอยบล็อก Producer เมื่อบัฟเฟอร์เต็ม (`empty == 0`) และถูกเพิ่มค่าเมื่อ Consumer ดึงข้อมูลออก",
            connectsTo: [{ targetId: "buffer", relationLabel: "tracks free slots" }],
          },
          {
            id: "sem_mutex",
            label: "mutex (Binary = 1)",
            layer: "middle",
            summary: "ล็อก Critical Section",
            detail:
              "เริ่มต้นที่ `1` รับประกัน Mutual Exclusion ว่าในขณะหนึ่งจะมีเพียง Producer หรือ Consumer เพียงตัวเดียวที่ปรับแก้ index และข้อมูลใน Buffer",
            connectsTo: [{ targetId: "buffer", relationLabel: "guards access" }],
          },
          {
            id: "sem_full",
            label: "full (Count = 0)",
            layer: "middle",
            summary: "นับจำนวนข้อมูลพร้อมใช้",
            detail:
              "เริ่มต้นที่ `0` คอยบล็อก Consumer เมื่อบัฟเฟอร์ยังว่างเปล่า และถูกเพิ่มค่าเมื่อ Producer ใส่ข้อมูลใหม่เสร็จสมบูรณ์",
            connectsTo: [{ targetId: "buffer", relationLabel: "tracks items" }],
          },
          {
            id: "buffer",
            label: "Circular Buffer [N]",
            layer: "bottom",
            summary: "Shared Array ขนาด N ช่อง",
            detail:
              "พื้นที่หน่วยความจำกลางเก็บข้อมูลด้วย pointer `in` และ `out` เข้าถึงได้เฉพาะเธรดที่ถือ `mutex` เท่านั้น",
            connectsTo: [],
          },
        ],
      },
    },
  ],
  quizzes: [
    {
      id: "q1",
      moduleId: "m1",
      type: "multiple_choice",
      prompt:
        "เหตุใดคำสั่ง `counter++` เพียงบรรทัดเดียวจึงสามารถเกิด Race Condition ได้เมื่อรันพร้อมกัน 2 โปรเซส?",
      options: [
        {
          id: "a",
          text: "เพราะในระดับคำสั่งเครื่องมันถูกแยกเป็น LOAD → ADD → STORE ซึ่งอาจโดน Context Switch คั่นกลางได้",
          explanation:
            "ถูกต้อง! เมื่อโปรเซสหนึ่งโดนสลับออกก่อน STORE อีกโปรเซสจะอ่านค่าเก่าจาก RAM ไปบวกแล้วเขียนทับกัน (Lost Update)",
        },
        {
          id: "b",
          text: "เพราะ CPU Registers ของทั้งสองโปรเซสใช้หน่วยความจำชุดเดียวกันโดยไม่แยก PCB",
          explanation:
            "ผิด! OS เซฟค่า Registers ของแต่ละโปรเซสแยกไว้ใน PCB อยู่แล้ว ตัวที่แชร์กันและเกิดปัญหาคือตัวแปร `counter` ใน Shared RAM",
        },
        {
          id: "c",
          text: "เพราะตัวดำเนินการ `++` ไม่รองรับเลขจำนวนเต็มในหน่วยความจำร่วม",
          explanation:
            "ผิด! ตัวดำเนินการ `++` ทำงานได้ปกติ เพียงแต่ไม่เป็น Atomic ในระดับฮาร์ดแวร์",
        },
        {
          id: "d",
          text: "เพราะคอมไพเลอร์จะลบคำสั่ง `counter++` ทิ้งเสมอเมื่อเปิดโหมด Multi-Thread",
          explanation:
            "ผิด! ปัญหาหลักเกิดจากการ Interleaving ของคำสั่งเครื่อง ไม่ใช่การลบโค้ดทิ้ง",
        },
      ],
      correctOptionId: "a",
    },
    {
      id: "q2",
      moduleId: "m1",
      type: "sequence_order",
      prompt:
        "เรียงลำดับจังหวะที่ทำให้เกิด Lost Update (`counter = 5` จบที่ `6` แทนที่จะเป็น `7`) ให้ถูกต้อง",
      items: [
        { id: "s1", label: "P₀ กลับมา STORE ค่า R₀ = 6 ทับลง RAM" },
        { id: "s2", label: "P₀ โหลด counter = 5 เข้า R₀ และบวกเป็น 6" },
        { id: "s3", label: "P₁ โหลด counter = 5, บวกเป็น 6 แล้ว STORE ลง RAM" },
        { id: "s4", label: "เกิด Context Switch สลับจาก P₀ ไป P₁ ก่อนที่ P₀ จะ STORE" },
      ],
      correctOrder: ["s2", "s4", "s3", "s1"],
      explanation:
        "P₀ คำนวณได้ 6 แต่โดนสลับออกก่อนเซฟ → P₁ อ่านค่า 5 เดิมแล้วเขียน 6 → P₀ กลับมาเขียน 6 ทับ ทำให้การบวกหายไป 1 ครั้ง",
    },
    {
      id: "q3",
      moduleId: "m2",
      type: "multiple_choice",
      prompt:
        "ใน Peterson's Solution ถ้า `P₀` และ `P₁` ตั้ง `flag[0] = true` และ `flag[1] = true` พร้อมกัน จากนั้น `P₁` เขียน `turn = 0` ก่อน แล้ว `P₀` เขียน `turn = 1` ทีหลัง ใครจะได้เข้า Critical Section ก่อน?",
      options: [
        {
          id: "a",
          text: "P₀ เข้าได้ก่อน เพราะเป็นฝ่ายเขียนค่า turn ล่าสุด",
          explanation:
            "ผิด! เมื่อ `turn == 1` เงื่อนไขรอของ `P₀` คือ `(flag[1] && turn == 1)` จะเป็นจริง ทำให้ `P₀` ต้องรอ",
        },
        {
          id: "b",
          text: "P₁ เข้าได้ก่อน เพราะเงื่อนไขรอ (flag[0] && turn == 0) ของ P₁ เป็นเท็จทันที",
          explanation:
            "ถูกต้อง! ค่าสุดท้าย `turn = 1` ทำให้ `P₁` หลุดจากลูปเข้า Critical Section ได้คนเดียว ส่วน `P₀` รอจน `P₁` ปลด `flag[1] = false`",
        },
        {
          id: "c",
          text: "เข้าได้พร้อมกันทั้งคู่เพราะ flag เป็น true ทั้งสองตัว",
          explanation:
            "ผิด! ตัวแปร `turn` เก็บได้ค่าเดียวเท่านั้น จึงไม่มีทางที่ทั้งคู่จะหลุดจากลูปพร้อมกัน",
        },
        {
          id: "d",
          text: "ติด Deadlock ทั้งคู่เพราะต่างคนต่างยกสิทธิ์ให้อีกฝ่าย",
          explanation:
            "ผิด! `turn` เป็นตัวตัดสินขาด (Tie-breaker) ทำให้มี 1 ฝั่งหลุดเข้าไปเสมอ",
        },
      ],
      correctOptionId: "b",
    },
    {
      id: "q4",
      moduleId: "m3",
      type: "multiple_choice",
      prompt:
        "สถานการณ์ใดที่การใช้ Spinlock (Busy Waiting) มีประสิทธิภาพดีกว่า Blocking Mutex อย่างชัดเจน?",
      options: [
        {
          id: "a",
          text: "ระบบ Single-Core ที่ Critical Section ต้องรออ่านไฟล์จาก SSD",
          explanation:
            "ผิด! บน Single-Core และงานรอ I/O นานๆ Spinlock จะเผา CPU เปล่าและกีดขวางผู้ถือล็อก",
        },
        {
          id: "b",
          text: "ระบบ Multi-Core ที่ถือ Lock สั้นมากๆ น้อยกว่าต้นทุนของ 2 Context Switches",
          explanation:
            "ถูกต้อง! บน Multi-Core คอร์อื่นสามารถปล่อย Lock ได้ทันที การหมุนรอสั้นๆ จึงเร็วกว่าการสั่งเธรดหลับแล้วปลุกขึ้นมาใหม่",
        },
        {
          id: "c",
          text: "ทุกสถานการณ์ เพราะ Spinlock ไม่เคยกินทรัพยากร CPU",
          explanation:
            "ผิด! Spinlock กิน CPU 100% บนคอร์ที่หมุนรอ จึงคุ้มค่าเฉพาะเมื่อรอล็อกสั้นมากบน Multi-Core เท่านั้น",
        },
        {
          id: "d",
          text: "เมื่อต้องการจัดการ Connection Pool ที่มี 10 ช่องพร้อมกัน",
          explanation:
            "ผิด! การคุมทรัพยากรที่มีหลายช่องควรใช้ Counting Semaphore แบบ Blocking",
        },
      ],
      correctOptionId: "b",
    },
    {
      id: "q5",
      moduleId: "m4",
      type: "multiple_choice",
      prompt:
        "ในปัญหา Bounded-Buffer จะเกิดอะไรขึ้นถ้า Producer เขียน `wait(mutex)` ก่อน `wait(empty)` แล้วบัฟเฟอร์เต็มพอดี (`empty = 0`)?",
      options: [
        {
          id: "a",
          text: "ทำงานปกติแต่ช้าลงเล็กน้อยเพราะต้องตรวจล็อกสองรอบ",
          explanation: "ผิด! ลำดับนี้ทำให้ระบบหยุดชะงักถาวร ไม่ใช่แค่ช้าลง",
        },
        {
          id: "b",
          text: "เกิด Deadlock เพราะ Producer หลับรอ empty โดยยังถือ mutex ค้างไว้ ทำให้ Consumer เข้ามาหยิบของไม่ได้",
          explanation:
            "ถูกต้อง! Producer รอ Consumer ปลด `empty` แต่ Consumer ก็รอ Producer ปลด `mutex` เกิด Circular Wait ทันที",
        },
        {
          id: "c",
          text: "ข้อมูลในบัฟเฟอร์จะถูกเขียนทับโดยไม่แจ้งเตือน",
          explanation:
            "ผิด! Producer จะถูกบล็อกที่ `wait(empty)` ก่อนเขียนลงบัฟเฟอร์ แต่ปัญหาคือมันถือ `mutex` ค้างไว้จน Consumer ทำงานไม่ได้",
        },
        {
          id: "d",
          text: "Consumer จะดึงข้อมูลออกได้ตามปกติแล้วปลุก Producer ขึ้นมาเอง",
          explanation:
            "ผิด! Consumer ต้องเรียก `wait(mutex)` ก่อนเข้าหยิบข้อมูล ซึ่งจะติดค้างเพราะ Producer ยังไม่ปล่อย `mutex`",
        },
      ],
      correctOptionId: "b",
    },
    {
      id: "q6",
      moduleId: "m4",
      type: "sequence_order",
      prompt:
        "เรียงลำดับการทำงานที่ถูกต้องของ Producer ใน Bounded-Buffer เพื่อไม่ให้เกิด Deadlock",
      items: [
        { id: "p1", label: "signal(full) — แจ้ง Consumer ว่ามีของเพิ่ม" },
        { id: "p2", label: "wait(mutex) — ล็อกบัฟเฟอร์เข้า Critical Section" },
        { id: "p3", label: "wait(empty) — จองช่องว่างในบัฟเฟอร์ก่อน" },
        { id: "p4", label: "เขียนข้อมูลใหม่ลง Circular Buffer" },
        { id: "p5", label: "signal(mutex) — ปลดล็อกบัฟเฟอร์" },
      ],
      correctOrder: ["p3", "p2", "p4", "p5", "p1"],
      explanation:
        "ต้องจองช่องว่างด้วย wait(empty) ก่อนถือ wait(mutex) เสมอ จากนั้นจึงเขียนข้อมูล ปลดล็อก mutex และแจ้ง Consumer ด้วย signal(full)",
    },
  ],
};

export const SAMPLE_LESSON_TELEMETRY: LessonPipelineTelemetry = {
  totalLatencyMs: 14820,
  timeToFirstBatchMs: 6410,
  outlineLatencyMs: 1180,
  modelsUsed: { "gemini-3.1-flash-lite": 4 },
  fallbackCount: 0,
  retryCount: 0,
  healedIssuesCount: 0,
  visionSlidesCount: 7,
  textOnlySlidesCount: 11,
  inputTokens: 9840,
  outputTokens: 6920,
  estimatedCostUsd: 0.003752,
  estimatedCostThb: 0.1294,
  cacheHit: true,
  completedBatches: 3,
  totalBatches: 3,
};
