import type { LessonPlan } from "@/types/lesson";

export const DEMO_LESSON: LessonPlan = {
  id: "demo-http-tcp",
  lessonTitle: "เจาะลึกเบื้องหลังเว็บ: HTTP & TCP Networking",
  overview:
    "เมื่อคุณเปิดเว็บ เกิดอะไรขึ้นบ้างใน 1 วินาทีนั้น? บทเรียนนี้พาไปดู **TCP 3-Way Handshake**, เปรียบเทียบ **TCP vs UDP** และไล่เส้นทางของ request ผ่าน DNS, CDN, Load Balancer จนถึง Database",
  detectedLanguage: "th",
  mode: "deep_mastery",
  modules: [
    {
      id: "m1",
      title: "TCP Handshake & HTTP Request",
      sourceSlides: [1, 2, 3],
      estimatedMinutes: 6,
      coreContent: {
        summary:
          "ก่อนส่งข้อมูล HTTP, client ต้องสร้าง connection กับ server ด้วย **TCP 3-Way Handshake** ก่อน",
        keyPoints: [
          "`SYN` → client ขอเริ่มการเชื่อมต่อ",
          "`SYN-ACK` → server ตอบรับและขอเชื่อมต่อกลับ",
          "`ACK` → client ยืนยัน แล้ว connection พร้อมใช้งาน",
          "หลังจากนั้นจึงส่ง `HTTP GET` และรับ `200 OK`",
        ],
      },
      extraContent: {
        gapIdentified: "สไลด์ข้ามไปที่ HTTP เลย โดยไม่อธิบายว่าทำไมต้อง handshake 3 ครั้ง ไม่ใช่ 2",
        explanation:
          "การ handshake 3 ครั้งทำให้ **ทั้งสองฝั่ง** ยืนยันได้ว่า\n- ฝั่งเราส่งได้ และฝั่งตรงข้ามรับได้\n- ฝั่งตรงข้ามส่งได้ และเรารับได้\n\nพร้อมกับแลกเปลี่ยน **sequence number** เริ่มต้น เพื่อใช้เรียงลำดับและตรวจจับ packet ที่หายไป",
        analogy:
          "เหมือนโทรศัพท์: \"ฮัลโหล ได้ยินไหม?\" (SYN) → \"ได้ยินครับ แล้วคุณได้ยินผมไหม?\" (SYN-ACK) → \"ได้ยินเหมือนกัน\" (ACK) แล้วค่อยเริ่มคุยธุระ",
      },
      sideQuest: {
        triggerLabel: "ยังไม่เก็ต? ปูพื้นฐานเรื่อง Sequence Number ตรงนี้",
        title: "Sequence Number คืออะไร?",
        explanation:
          "TCP แบ่งข้อมูลเป็นชิ้นเล็ก ๆ (**segment**) แล้วติดเลขลำดับให้แต่ละชิ้น เพราะ packet อาจเดินทางมาถึงไม่เรียงกัน\n- ผู้รับใช้เลขเพื่อ **เรียงกลับ** ให้ถูกต้อง\n- ถ้าเลขขาดไป ก็รู้ว่าต้องขอส่ง **ใหม่ (retransmit)**",
        takeaway: "Sequence number = เลขหน้าหนังสือที่ทำให้ข้อมูลไม่สลับหน้า",
      },
      visual: {
        type: "step_flow",
        title: "TCP 3-Way Handshake → HTTP Request",
        subtitle: "กด Play หรือ Next เพื่อดู packet วิ่งระหว่างแต่ละโหนด",
        nodes: [
          { id: "client", label: "Client", role: "Browser ของคุณ", icon: "laptop" },
          { id: "router", label: "Network", role: "Router / Internet", icon: "router" },
          { id: "server", label: "Web Server", role: "เครื่องที่โฮสต์เว็บ", icon: "server" },
        ],
        steps: [
          { stepNumber: 1, activeNodeId: "client", targetNodeId: "server", packetLabel: "SYN (seq=100)", title: "Client ส่ง SYN", description: "Client ขอเปิด connection พร้อมแจ้ง sequence number เริ่มต้น = 100" },
          { stepNumber: 2, activeNodeId: "server", targetNodeId: "client", packetLabel: "SYN-ACK (seq=300, ack=101)", title: "Server ตอบ SYN-ACK", description: "Server ตอบรับ (ack=101) และส่ง sequence number ของตัวเอง (300) กลับมา" },
          { stepNumber: 3, activeNodeId: "client", targetNodeId: "server", packetLabel: "ACK (ack=301)", title: "Client ยืนยันด้วย ACK", description: "Connection ถูกสร้างเรียบร้อย ทั้งสองฝั่งพร้อมส่งข้อมูล" },
          { stepNumber: 4, activeNodeId: "client", targetNodeId: "server", packetLabel: "GET /api/users", title: "ส่ง HTTP Request", description: "ตอนนี้ client ส่ง `HTTP GET /api/users` ผ่าน connection ที่เพิ่งสร้าง" },
          { stepNumber: 5, activeNodeId: "server", targetNodeId: "client", packetLabel: "200 OK + JSON", title: "Server ตอบ 200 OK", description: "Server ประมวลผลแล้วส่ง response เป็น JSON กลับมา" },
        ],
      },
    },
    {
      id: "m2",
      title: "TCP vs UDP Trade-offs",
      sourceSlides: [4, 5],
      estimatedMinutes: 5,
      coreContent: {
        summary: "**TCP** เน้นความถูกต้อง ส่วน **UDP** เน้นความเร็วและความเรียบง่าย",
        keyPoints: ["TCP: reliable, ordered, connection-oriented", "UDP: connectionless, ไม่รับประกันการส่งถึง", "เลือกตามลักษณะงาน"],
      },
      extraContent: {
        gapIdentified: "สไลด์บอกแค่ว่า UDP \"ไม่ reliable\" แต่ไม่ได้อธิบายว่าทำไมบางงานถึงยอมแลก",
        explanation:
          "ใน **live video** หรือ **เกมออนไลน์** packet เก่าที่มาช้าไม่มีประโยชน์แล้ว การรอส่งซ้ำ (retransmit) ของ TCP จะทำให้ภาพกระตุกมากกว่าการข้ามไปเลย\n\nดังนั้น *\"เร็วแต่ขาดบ้าง\"* ดีกว่า *\"ครบแต่ช้า\"* สำหรับงาน real-time",
        analogy: "TCP เหมือนไปรษณีย์ลงทะเบียน (มีใบรับ), UDP เหมือนโยนใบปลิว (เร็ว แต่ไม่รู้ว่าถึงมือหรือไม่)",
      },
      visual: {
        type: "compare_matrix",
        title: "TCP vs UDP",
        subtitle: "คลิกแต่ละหัวข้อเพื่อดูการแลกเปลี่ยน (trade-off)",
        leftItem: { name: "TCP", tagline: "Reliable stream", accent: "indigo" },
        rightItem: { name: "UDP", tagline: "Fast datagram", accent: "amber" },
        dimensions: [
          { id: "rel", label: "Reliability", leftValue: "รับประกันการส่งถึง มี retransmit", rightValue: "ไม่รับประกัน packet อาจหาย", tradeoffNote: "ความน่าเชื่อถือของ TCP แลกมาด้วย overhead และ latency", winner: "left" },
          { id: "lat", label: "Latency", leftValue: "สูงกว่า (handshake + รอ ACK)", rightValue: "ต่ำ ส่งได้ทันที", tradeoffNote: "UDP ไม่ต้องรอ handshake จึงเริ่มส่งได้ทันที", winner: "right" },
          { id: "ord", label: "Ordering", leftValue: "เรียงลำดับให้เสมอ", rightValue: "ไม่รับประกันลำดับ", tradeoffNote: "ถ้าแอปต้องการลำดับ แต่ใช้ UDP ต้องเขียนเองในชั้น application", winner: "left" },
          { id: "ovh", label: "Overhead", leftValue: "Header ใหญ่ (20+ bytes) + state", rightValue: "Header เล็ก (8 bytes)", tradeoffNote: "UDP เบากว่ามาก เหมาะกับข้อความสั้น ๆ เช่น DNS", winner: "right" },
          { id: "use", label: "Best For", leftValue: "เว็บ, อีเมล, โอนไฟล์", rightValue: "วิดีโอสด, เกม, DNS, VoIP", tradeoffNote: "เลือกตามคำถามว่า \"ยอมเสียข้อมูลบางส่วนเพื่อความเร็วได้ไหม?\"", winner: "tie" },
        ],
      },
    },
    {
      id: "m3",
      title: "สถาปัตยกรรมของ Web Request",
      sourceSlides: [6, 7, 8],
      estimatedMinutes: 6,
      coreContent: {
        summary: "Request หนึ่งครั้งผ่านหลายชั้น: **Browser → DNS → CDN → Load Balancer → App Server → Database**",
        keyPoints: ["DNS แปลงชื่อโดเมนเป็น IP", "CDN เสิร์ฟไฟล์ static ใกล้ผู้ใช้", "Load Balancer กระจายงาน", "App Server ประมวลผล และอ่าน/เขียน Database"],
      },
      extraContent: {
        gapIdentified: "สไลด์แสดงแต่ละชั้นแยกกัน แต่ไม่ได้อธิบายว่าชั้นเหล่านี้ \"คุยกัน\" อย่างไร",
        explanation:
          "คลิกโหนดในแผนภาพเพื่อดูว่าแต่ละส่วนเชื่อมกับส่วนอื่นอย่างไร\n- Browser ถาม **DNS** ก่อน แล้วค่อยไปที่ **CDN**\n- ถ้า CDN ไม่มีไฟล์ (cache miss) จึงส่งต่อให้ **Load Balancer**\n- App Server เป็นตัวเดียวที่คุยกับ **Database**",
        analogy: "เหมือนสั่งอาหาร: DNS คือสมุดโทรศัพท์หาร้าน, CDN คือสาขาใกล้บ้าน, Load Balancer คือพนักงานแจกออเดอร์ให้พ่อครัว",
      },
      visual: {
        type: "interactive_diagram",
        title: "Modern Web Request Architecture",
        subtitle: "คลิกโหนดเพื่อดูว่ามันทำงานร่วมกับส่วนอื่นอย่างไร",
        nodes: [
          { id: "browser", label: "Browser", layer: "top", summary: "จุดเริ่มต้นของ request", detail: "Browser ถาม DNS เพื่อหา IP แล้วส่ง `HTTPS request` ไปยัง CDN edge ที่ใกล้ที่สุด", connectsTo: [{ targetId: "dns", relationLabel: "resolve" }, { targetId: "cdn", relationLabel: "HTTPS" }] },
          { id: "dns", label: "DNS Resolver", layer: "middle", summary: "แปลงชื่อเป็น IP", detail: "แปลง `example.com` เป็น IP address ของ CDN/Load Balancer และ cache ผลลัพธ์ไว้ตาม TTL", connectsTo: [] },
          { id: "cdn", label: "CDN Edge", layer: "middle", summary: "Cache ใกล้ผู้ใช้", detail: "ถ้ามีไฟล์ใน cache จะตอบทันที ถ้าไม่มี (cache miss) จะส่งต่อให้ Load Balancer", connectsTo: [{ targetId: "lb", relationLabel: "cache miss" }] },
          { id: "lb", label: "Load Balancer", layer: "middle", summary: "กระจายงาน", detail: "เลือก App Server ที่ว่างและ healthy เพื่อให้ไม่มีเครื่องใดทำงานหนักเกินไป", connectsTo: [{ targetId: "app", relationLabel: "forward" }] },
          { id: "app", label: "App Server", layer: "bottom", summary: "Business logic", detail: "ประมวลผลคำขอ ตรวจสอบสิทธิ์ และ query ข้อมูลจาก Database ก่อนตอบ `200 OK`", connectsTo: [{ targetId: "db", relationLabel: "query" }] },
          { id: "db", label: "Database", layer: "bottom", summary: "เก็บข้อมูลถาวร", detail: "เก็บข้อมูลผู้ใช้และเนื้อหา คืนผลลัพธ์ให้ App Server เท่านั้น ไม่เปิดให้ภายนอกเข้าถึงตรง ๆ", connectsTo: [] },
        ],
      },
    },
  ],
  quizzes: [
    {
      id: "q1",
      moduleId: "m1",
      type: "multiple_choice",
      prompt: "ทำไม TCP ต้องใช้ handshake 3 ครั้ง แทนที่จะเป็น 2 ครั้ง?",
      options: [
        { id: "a", text: "เพื่อให้ทั้งสองฝั่งยืนยันได้ว่าทั้งส่งและรับได้ และแลก sequence number", explanation: "ถูกต้อง! ครั้งที่ 3 (ACK) ทำให้ server รู้ว่า client รับ SYN-ACK ได้จริง" },
        { id: "b", text: "เพราะต้องเข้ารหัสข้อมูล 3 รอบ", explanation: "ผิด การเข้ารหัสเป็นหน้าที่ของ TLS ไม่ใช่ TCP handshake" },
        { id: "c", text: "เพื่อให้ช้าลงและลดภาระ server", explanation: "ผิด handshake ไม่ได้ออกแบบมาให้ช้า แต่เพื่อความน่าเชื่อถือ" },
        { id: "d", text: "เพื่อดาวน์โหลดหน้าเว็บครบ 3 ส่วน", explanation: "ผิด handshake เกิดก่อนการส่งข้อมูล HTTP ใด ๆ" },
      ],
      correctOptionId: "a",
    },
    {
      id: "q2",
      moduleId: "m1",
      type: "sequence_order",
      prompt: "เรียงลำดับการทำงานให้ถูกต้อง: จากเปิด connection จนได้ response",
      items: [
        { id: "i1", label: "Server ตอบ 200 OK + JSON" },
        { id: "i2", label: "Client ส่ง SYN" },
        { id: "i3", label: "Client ส่ง ACK" },
        { id: "i4", label: "Client ส่ง HTTP GET" },
        { id: "i5", label: "Server ตอบ SYN-ACK" },
      ],
      correctOrder: ["i2", "i5", "i3", "i4", "i1"],
      explanation: "Handshake (SYN → SYN-ACK → ACK) ต้องเสร็จก่อน จึงส่ง HTTP GET และรับ 200 OK ได้",
    },
    {
      id: "q3",
      moduleId: "m2",
      type: "multiple_choice",
      prompt: "คุณกำลังทำเกมยิงออนไลน์ที่ต้องการ latency ต่ำ ควรเลือกโปรโตคอลใดสำหรับส่งตำแหน่งผู้เล่น?",
      options: [
        { id: "a", text: "TCP เพราะไม่ให้ packet หายเลย", explanation: "ผิด ตำแหน่งเก่าที่มาช้าไม่มีประโยชน์ การรอ retransmit ทำให้เกิด lag" },
        { id: "b", text: "UDP เพราะตำแหน่งใหม่แทนที่ของเก่าได้ และเน้นความเร็ว", explanation: "ถูกต้อง! ถ้าเสีย packet หนึ่งก็แค่รอ update ถัดไป" },
        { id: "c", text: "ไม่ต่างกัน", explanation: "ผิด ทั้งสองมี trade-off ต่างกันชัดเจนเรื่อง latency และ reliability" },
      ],
      correctOptionId: "b",
    },
    {
      id: "q4",
      moduleId: "m3",
      type: "sequence_order",
      prompt: "เรียงลำดับเส้นทางของ request (cache miss) ให้ถูกต้อง",
      items: [
        { id: "s1", label: "App Server query Database" },
        { id: "s2", label: "Browser ถาม DNS" },
        { id: "s3", label: "Load Balancer เลือก App Server" },
        { id: "s4", label: "CDN Edge (cache miss)" },
      ],
      correctOrder: ["s2", "s4", "s3", "s1"],
      explanation: "ต้องรู้ IP จาก DNS ก่อน → CDN ตรวจ cache → ถ้า miss ส่งต่อ Load Balancer → App Server ไปเรียก Database",
    },
  ],
};
