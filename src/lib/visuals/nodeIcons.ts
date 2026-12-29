import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Box,
  Brain,
  CheckCircle2,
  Clock,
  Code,
  Cog,
  Cpu,
  Database,
  FileText,
  Folder,
  GitBranch,
  Globe,
  HardDrive,
  Laptop,
  Layers,
  ListOrdered,
  Lock,
  Mail,
  MemoryStick,
  Router,
  Search,
  Send,
  Server,
  Shield,
  Shuffle,
  Terminal,
  Timer,
  User,
  Users,
  Wifi,
  Zap,
  type LucideIcon,
} from "lucide-react";

export const NODE_ICON_KEYS = [
  // Compute / OS
  "cpu",
  "hard-drive",
  "memory-stick",
  "terminal",
  "cog",
  "layers",
  "list-ordered",
  "arrow-left-right",
  "shuffle",
  "clock",
  "timer",
  "zap",
  "activity",
  // Network / Web
  "server",
  "globe",
  "laptop",
  "wifi",
  "router",
  "shield",
  "lock",
  "mail",
  "send",
  // Data / AI / Code
  "database",
  "code",
  "git-branch",
  "brain",
  "bar-chart",
  "file-text",
  "folder",
  "box",
  "search",
  // People / State
  "user",
  "users",
  "bell",
  "alert-triangle",
  "check-circle",
] as const;

export type NodeIconKey = (typeof NODE_ICON_KEYS)[number];

export const NODE_ICON_MAP: Record<NodeIconKey, LucideIcon> = {
  // Compute / OS
  cpu: Cpu,
  "hard-drive": HardDrive,
  "memory-stick": MemoryStick,
  terminal: Terminal,
  cog: Cog,
  layers: Layers,
  "list-ordered": ListOrdered,
  "arrow-left-right": ArrowLeftRight,
  shuffle: Shuffle,
  clock: Clock,
  timer: Timer,
  zap: Zap,
  activity: Activity,
  // Network / Web
  server: Server,
  globe: Globe,
  laptop: Laptop,
  wifi: Wifi,
  router: Router,
  shield: Shield,
  lock: Lock,
  mail: Mail,
  send: Send,
  // Data / AI / Code
  database: Database,
  code: Code,
  "git-branch": GitBranch,
  brain: Brain,
  "bar-chart": BarChart3,
  "file-text": FileText,
  folder: Folder,
  box: Box,
  search: Search,
  // People / State
  user: User,
  users: Users,
  bell: Bell,
  "alert-triangle": AlertTriangle,
  "check-circle": CheckCircle2,
};

const KEYWORD_RULES: [RegExp, LucideIcon][] = [
  [/\b(cpu|processor|alu|execute|execution|compute|core)\b/i, Cpu],
  [/\bi\/o\b|\b(io|disk|storage|ssd|hdd|wait|waiting|device|peripheral)\b/i, HardDrive],
  [/\b(memory|ram|rom|cache|mmu|tlb|heap|paging|frame)\b/i, MemoryStick],
  [/\b(queue|fifo|lifo|buffer|ready|pool|waiting\s+list)\b/i, ListOrdered],
  [/\b(dispatch|dispatcher|context\s*switch|switch|scheduler|scheduling|swap|handoff)\b/i, ArrowLeftRight],
  [/\b(process|thread|task|job|pcb|shell|cli|terminal|worker|p[_\s-]?\d+)\b/i, Terminal],
  [/\b(router|gateway|proxy|load\s*balancer|switchboard|nat)\b/i, Router],
  [/\b(server|host|backend|origin|api|service|microservice|broker)\b/i, Server],
  [/\b(client|browser|frontend|laptop|desktop|endpoint|workstation)\b/i, Laptop],
  [/\b(wifi|wi-fi|wireless|radio|antenna)\b/i, Wifi],
  [/\b(network|internet|packet|tcp|udp|http|https|dns|cdn|web|ip|socket)\b/i, Globe],
  [/\b(database|db|sql|nosql|table|warehouse|redis|postgres|mysql|mongo)\b/i, Database],
  [/\b(shield|firewall|waf|guard|defense|protect)\b/i, Shield],
  [/\b(lock|mutex|semaphore|security|auth|encrypt|encryption|tls|ssl|token)\b/i, Lock],
  [/\b(mail|email|smtp|inbox|message)\b/i, Mail],
  [/\b(send|emit|publish|transmit|push|request)\b/i, Send],
  [/\b(tree|branch|fork|git|merge|dag|graph)\b/i, GitBranch],
  [/\b(brain|ai|ml|llm|neural|model|agent|inference|transformer)\b/i, Brain],
  [/\b(chart|metric|metrics|analytics|stat|stats|benchmark|throughput|plot)\b/i, BarChart3],
  [/\b(code|compile|compiler|parser|script|function|program|kernel)\b/i, Code],
  [/\b(file|document|doc|log|pdf|slide|report)\b/i, FileText],
  [/\b(folder|directory|filesystem|bucket)\b/i, Folder],
  [/\b(box|container|package|module|docker|payload|segment)\b/i, Box],
  [/\b(search|query|lookup|resolve|resolver|find|scan)\b/i, Search],
  [/\b(clock|time|quantum|slice|ttl)\b/i, Clock],
  [/\b(timer|stopwatch|countdown|latency|delay|timeout)\b/i, Timer],
  [/\b(shuffle|random|round[- ]?robin|balance|distribute)\b/i, Shuffle],
  [/\b(layer|layers|stack|osi|tier|pipeline|stage)\b/i, Layers],
  [/\b(cog|config|setting|engine|system|daemon|os)\b/i, Cog],
  [/\b(zap|interrupt|irq|event|trigger|burst|signal)\b/i, Zap],
  [/\b(activity|monitor|pulse|health|heartbeat|state)\b/i, Activity],
  [/\b(bottleneck|warning|starvation|deadlock|error|fault|alert|crash)\b/i, AlertTriangle],
  [/\b(bell|notify|notification|alarm|webhook)\b/i, Bell],
  [/\b(complete|completed|done|success|valid|commit|ack|verify|check)\b/i, CheckCircle2],
  [/\b(users|team|group|cluster|clients|peers)\b/i, Users],
  [/\b(user|actor|person|student|admin|owner)\b|ผู้ใช้/i, User],
];

function normalizeIconKey(key?: string): string {
  return (key ?? "")
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, "-");
}

export function isValidNodeIconKey(key?: string): key is NodeIconKey {
  const norm = normalizeIconKey(key);
  return Object.prototype.hasOwnProperty.call(NODE_ICON_MAP, norm);
}

/**
 * Resolves a curated Lucide icon for a StepFlow node:
 * 1. Exact case-insensitive match against the curated `NODE_ICON_MAP` allowlist.
 * 2. Smart keyword fallback matching `label` + `sublabel`.
 * 3. Returns `null` if neither matches (allowing graceful short-badge fallback).
 */
export function resolveNodeIcon(
  iconKey?: string,
  label?: string,
  sublabel?: string,
): LucideIcon | null {
  const normalized = normalizeIconKey(iconKey);
  if (normalized && Object.prototype.hasOwnProperty.call(NODE_ICON_MAP, normalized)) {
    return NODE_ICON_MAP[normalized as NodeIconKey];
  }

  const haystack = `${label ?? ""} ${sublabel ?? ""}`.trim();
  if (!haystack) return null;

  for (const [pattern, icon] of KEYWORD_RULES) {
    if (pattern.test(haystack)) {
      return icon;
    }
  }

  return null;
}
