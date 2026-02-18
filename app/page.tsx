'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { useRAGKnowledgeBase, validateFile } from '@/lib/ragKnowledgeBase'
import type { RAGDocument } from '@/lib/ragKnowledgeBase'
import { cn } from '@/lib/utils'
import { generateUUID } from '@/lib/utils'
import { FiMessageSquare, FiPhone, FiSettings, FiClock, FiHome, FiSend, FiPhoneCall, FiPhoneOff, FiMic, FiMicOff, FiUpload, FiTrash2, FiSearch, FiFilter, FiChevronRight, FiX, FiAlertCircle, FiCheckCircle, FiLoader, FiFile, FiGlobe, FiUsers, FiActivity, FiMenu, FiRefreshCw, FiVolume2, FiDatabase } from 'react-icons/fi'

// ============================================================
// CONSTANTS
// ============================================================
const CHAT_AGENT_ID = '69954bdd8731d1e277a7024b'
const VOICE_AGENT_ID = '69954bec75f73199e604a193'
const RAG_ID = '69954bbc869797813b0a4660'

// ============================================================
// TYPES
// ============================================================
interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  text: string
  timestamp: string
  sources?: string[]
  needsEscalation?: boolean
  escalationReason?: string
}

interface ChatSession {
  id: string
  sessionId: string
  customerName: string
  status: 'active' | 'resolved' | 'escalated'
  channel: 'chat' | 'voice'
  messages: ChatMessage[]
  createdAt: string
  updatedAt: string
  summary?: string
}

interface VoiceTranscript {
  role: string
  text: string
  time: string
}

interface ConversationRecord {
  id: string
  date: string
  customer: string
  channel: 'chat' | 'voice'
  duration: string
  messageCount: number
  status: 'active' | 'resolved' | 'escalated'
  summary: string
}

interface SettingsState {
  tone: number
  greeting: string
  chatEnabled: boolean
  voiceEnabled: boolean
}

type TabKey = 'dashboard' | 'chat' | 'voice' | 'history' | 'settings'

// ============================================================
// SAMPLE DATA
// ============================================================
const SAMPLE_CHAT_SESSIONS: ChatSession[] = [
  {
    id: 'sample-1',
    sessionId: 'sess-a1b2c3',
    customerName: 'Eleanor Whitfield',
    status: 'resolved',
    channel: 'chat',
    messages: [
      { id: 'm1', role: 'user', text: 'How do I reset my account password?', timestamp: '10:14 AM', sources: [] },
      { id: 'm2', role: 'agent', text: 'To reset your password, navigate to Settings > Security > Change Password. You will receive a verification code via email. Enter the code and set your new password.\n\n**Important:** Passwords must be at least 12 characters and include uppercase, lowercase, and a number.', timestamp: '10:14 AM', sources: ['FAQ - Account Setup', 'Security Guide v3.2'] },
      { id: 'm3', role: 'user', text: 'Thank you, that worked perfectly.', timestamp: '10:16 AM', sources: [] },
      { id: 'm4', role: 'agent', text: 'You are welcome! Is there anything else I can help with today?', timestamp: '10:16 AM', sources: [] },
    ],
    createdAt: '2026-02-18T10:14:00Z',
    updatedAt: '2026-02-18T10:16:00Z',
    summary: 'Password reset assistance - resolved',
  },
  {
    id: 'sample-2',
    sessionId: 'sess-d4e5f6',
    customerName: 'Marcus Chen',
    status: 'escalated',
    channel: 'chat',
    messages: [
      { id: 'm5', role: 'user', text: 'I was charged twice for my subscription last month. Order #ORD-4829.', timestamp: '11:02 AM', sources: [] },
      { id: 'm6', role: 'agent', text: 'I understand your concern about the duplicate charge. I have located your order and can see the billing discrepancy. Unfortunately, billing disputes of this nature require a human specialist to process the refund.\n\nI am escalating this to our billing team who will reach out within 24 hours.', timestamp: '11:03 AM', sources: ['Billing Policy', 'Refund Procedures'], needsEscalation: true, escalationReason: 'Duplicate billing charge requires manual refund processing' },
    ],
    createdAt: '2026-02-18T11:02:00Z',
    updatedAt: '2026-02-18T11:03:00Z',
    summary: 'Duplicate billing charge - escalated to billing team',
  },
  {
    id: 'sample-3',
    sessionId: 'sess-g7h8i9',
    customerName: 'Sophia Bergmann',
    status: 'active',
    channel: 'chat',
    messages: [
      { id: 'm7', role: 'user', text: 'What integrations do you support with third-party CRMs?', timestamp: '11:30 AM', sources: [] },
      { id: 'm8', role: 'agent', text: 'We currently support the following CRM integrations:\n\n- **Salesforce** (full two-way sync)\n- **HubSpot** (contacts and deals)\n- **Zoho CRM** (contacts only)\n- **Pipedrive** (beta)\n\nEach integration can be configured under Settings > Integrations. Would you like setup instructions for a specific platform?', timestamp: '11:30 AM', sources: ['Integration Guide', 'Product Catalog 2026'] },
    ],
    createdAt: '2026-02-18T11:30:00Z',
    updatedAt: '2026-02-18T11:30:00Z',
    summary: 'CRM integration inquiry - in progress',
  },
]

const SAMPLE_HISTORY: ConversationRecord[] = [
  { id: 'h1', date: '2026-02-18', customer: 'Eleanor Whitfield', channel: 'chat', duration: '2 min', messageCount: 4, status: 'resolved', summary: 'Password reset assistance' },
  { id: 'h2', date: '2026-02-18', customer: 'Marcus Chen', channel: 'chat', duration: '1 min', messageCount: 2, status: 'escalated', summary: 'Duplicate billing charge' },
  { id: 'h3', date: '2026-02-17', customer: 'James Harlow', channel: 'voice', duration: '4 min 32 sec', messageCount: 0, status: 'resolved', summary: 'Product return inquiry' },
  { id: 'h4', date: '2026-02-17', customer: 'Amara Osei', channel: 'chat', duration: '3 min', messageCount: 6, status: 'resolved', summary: 'Shipping status update' },
  { id: 'h5', date: '2026-02-16', customer: 'Liam Fitzgerald', channel: 'voice', duration: '6 min 10 sec', messageCount: 0, status: 'escalated', summary: 'Technical outage report' },
]

// ============================================================
// HELPERS
// ============================================================
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-2 mb-1 font-serif">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-2 mb-1 font-serif">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-3 mb-2 font-serif">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm leading-relaxed">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}

function getStatusColor(status: string): string {
  switch (status) {
    case 'active': return 'bg-green-100 text-green-800 border-green-300'
    case 'resolved': return 'bg-blue-100 text-blue-800 border-blue-300'
    case 'escalated': return 'bg-amber-100 text-amber-800 border-amber-300'
    default: return 'bg-muted text-muted-foreground'
  }
}

// ============================================================
// SIDEBAR COMPONENT
// ============================================================
function Sidebar({ activeTab, onTabChange, isMobileOpen, onClose }: {
  activeTab: TabKey
  onTabChange: (tab: TabKey) => void
  isMobileOpen: boolean
  onClose: () => void
}) {
  const navItems: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: <FiHome size={18} /> },
    { key: 'chat', label: 'Chat', icon: <FiMessageSquare size={18} /> },
    { key: 'voice', label: 'Voice', icon: <FiPhone size={18} /> },
    { key: 'history', label: 'History', icon: <FiClock size={18} /> },
    { key: 'settings', label: 'Settings', icon: <FiSettings size={18} /> },
  ]

  return (
    <>
      {isMobileOpen && (
        <div className="fixed inset-0 bg-black/30 z-40 lg:hidden" onClick={onClose} />
      )}
      <aside className={cn(
        "fixed lg:static inset-y-0 left-0 z-50 w-64 bg-card border-r border-border/40 flex flex-col transition-transform duration-300 lg:translate-x-0",
        isMobileOpen ? 'translate-x-0' : '-translate-x-full'
      )}>
        <div className="h-16 flex items-center gap-3 px-6 border-b border-border/40">
          <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center">
            <FiActivity size={18} className="text-primary-foreground" />
          </div>
          <div>
            <h1 className="font-serif font-bold text-lg text-foreground tracking-wide">OmniServe</h1>
            <p className="text-[10px] font-sans text-muted-foreground uppercase tracking-widest">Customer Service</p>
          </div>
          <button onClick={onClose} className="ml-auto lg:hidden p-1 rounded hover:bg-muted">
            <FiX size={18} />
          </button>
        </div>

        <nav className="flex-1 py-4 px-3 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => { onTabChange(item.key); onClose() }}
              className={cn(
                "w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-sans transition-all duration-200",
                activeTab === item.key
                  ? 'bg-primary text-primary-foreground shadow-md'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              {item.icon}
              <span className="font-medium">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-4 mx-3 mb-3 bg-muted/60 rounded-lg">
          <p className="text-xs font-sans text-muted-foreground mb-1">Agents Connected</p>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-green-500" />
              <span className="text-xs font-sans text-foreground">Chat Support Agent</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-green-500" />
              <span className="text-xs font-sans text-foreground">Voice Support Agent</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  )
}

// ============================================================
// DASHBOARD SCREEN
// ============================================================
function DashboardScreen({ chatSessions, isCallActive, onNavigate }: {
  chatSessions: ChatSession[]
  isCallActive: boolean
  onNavigate: (tab: TabKey) => void
}) {
  const activeChatCount = chatSessions.filter(s => s.status === 'active').length
  const resolvedCount = chatSessions.filter(s => s.status === 'resolved').length
  const escalatedCount = chatSessions.filter(s => s.status === 'escalated').length

  const metrics = [
    { label: 'Active Chats', value: activeChatCount, icon: <FiMessageSquare size={20} />, color: 'text-green-600' },
    { label: 'Active Calls', value: isCallActive ? 1 : 0, icon: <FiPhone size={20} />, color: 'text-blue-600' },
    { label: 'Resolved Today', value: resolvedCount, icon: <FiCheckCircle size={20} />, color: 'text-primary' },
    { label: 'Escalated', value: escalatedCount, icon: <FiAlertCircle size={20} />, color: 'text-amber-600' },
  ]

  const recentSessions = chatSessions.slice(0, 5)

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-serif font-bold text-foreground mb-1">Dashboard</h2>
        <p className="text-sm font-sans text-muted-foreground">Overview of customer support activity</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((m) => (
          <div key={m.label} className="bg-card rounded-lg border border-border/40 p-5 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-3">
              <span className={cn("p-2 rounded-lg bg-muted", m.color)}>{m.icon}</span>
              <span className="text-3xl font-serif font-bold text-foreground">{m.value}</span>
            </div>
            <p className="text-sm font-sans text-muted-foreground">{m.label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-card rounded-lg border border-border/40 shadow-sm">
          <div className="flex items-center justify-between p-5 border-b border-border/30">
            <h3 className="font-serif font-semibold text-foreground">Recent Conversations</h3>
            <button onClick={() => onNavigate('history')} className="text-xs font-sans text-primary hover:underline flex items-center gap-1">
              View All <FiChevronRight size={12} />
            </button>
          </div>
          <div className="overflow-x-auto">
            {recentSessions.length === 0 ? (
              <div className="p-10 text-center">
                <FiMessageSquare size={32} className="mx-auto text-muted-foreground/50 mb-3" />
                <p className="text-sm font-sans text-muted-foreground">No conversations yet. Start a chat or enable sample data.</p>
              </div>
            ) : (
              <table className="w-full text-sm font-sans">
                <thead>
                  <tr className="border-b border-border/30">
                    <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Customer</th>
                    <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Channel</th>
                    <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Time</th>
                    <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSessions.map((sess) => (
                    <tr key={sess.id} className="border-b border-border/20 hover:bg-muted/30 transition-colors">
                      <td className="px-5 py-3 font-medium text-foreground">{sess.customerName}</td>
                      <td className="px-5 py-3">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          {sess.channel === 'chat' ? <FiMessageSquare size={14} /> : <FiPhone size={14} />}
                          {sess.channel === 'chat' ? 'Chat' : 'Voice'}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">{new Date(sess.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                      <td className="px-5 py-3">
                        <span className={cn("text-xs px-2 py-0.5 rounded-full border font-medium capitalize", getStatusColor(sess.status))}>{sess.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-card rounded-lg border border-border/40 p-5 shadow-sm">
            <h3 className="font-serif font-semibold text-foreground mb-4">Quick Actions</h3>
            <div className="space-y-3">
              <button onClick={() => onNavigate('chat')} className="w-full flex items-center gap-3 px-4 py-3 bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity font-sans text-sm font-medium">
                <FiMessageSquare size={16} />
                Open Chat Console
              </button>
              <button onClick={() => onNavigate('voice')} className="w-full flex items-center gap-3 px-4 py-3 bg-secondary text-secondary-foreground rounded-lg hover:bg-secondary/80 transition-colors font-sans text-sm font-medium">
                <FiPhone size={16} />
                Open Voice Console
              </button>
              <button onClick={() => onNavigate('settings')} className="w-full flex items-center gap-3 px-4 py-3 bg-muted text-foreground rounded-lg hover:bg-muted/80 transition-colors font-sans text-sm font-medium">
                <FiDatabase size={16} />
                Manage Knowledge Base
              </button>
            </div>
          </div>

          <div className="bg-card rounded-lg border border-border/40 p-5 shadow-sm">
            <h3 className="font-serif font-semibold text-foreground mb-3">System Status</h3>
            <div className="space-y-2 font-sans text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Chat Agent</span>
                <span className="flex items-center gap-1.5 text-green-600"><span className="w-2 h-2 rounded-full bg-green-500" /> Online</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Voice Agent</span>
                <span className="flex items-center gap-1.5 text-green-600"><span className="w-2 h-2 rounded-full bg-green-500" /> Online</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Knowledge Base</span>
                <span className="flex items-center gap-1.5 text-green-600"><span className="w-2 h-2 rounded-full bg-green-500" /> Active</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ============================================================
// CHAT CONSOLE SCREEN
// ============================================================
function ChatConsoleScreen({ chatSessions, setChatSessions, activeChatId, setActiveChatId, conversationHistory, setConversationHistory }: {
  chatSessions: ChatSession[]
  setChatSessions: React.Dispatch<React.SetStateAction<ChatSession[]>>
  activeChatId: string | null
  setActiveChatId: React.Dispatch<React.SetStateAction<string | null>>
  conversationHistory: ConversationRecord[]
  setConversationHistory: React.Dispatch<React.SetStateAction<ConversationRecord[]>>
}) {
  const [messageInput, setMessageInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showSources, setShowSources] = useState(false)
  const [searchFilter, setSearchFilter] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  const activeSession = chatSessions.find(s => s.id === activeChatId) || null

  const filteredSessions = chatSessions.filter(s =>
    s.customerName.toLowerCase().includes(searchFilter.toLowerCase())
  )

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [activeSession?.messages?.length, scrollToBottom])

  const startNewChat = () => {
    const newSession: ChatSession = {
      id: generateUUID(),
      sessionId: generateUUID(),
      customerName: `Customer ${chatSessions.length + 1}`,
      status: 'active',
      channel: 'chat',
      messages: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    setChatSessions(prev => [newSession, ...prev])
    setActiveChatId(newSession.id)
    setError(null)
  }

  const sendMessage = async () => {
    if (!messageInput.trim() || !activeSession || isLoading) return

    const userMsg: ChatMessage = {
      id: generateUUID(),
      role: 'user',
      text: messageInput.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }

    const currentInput = messageInput.trim()
    setChatSessions(prev => prev.map(s =>
      s.id === activeChatId
        ? { ...s, messages: [...s.messages, userMsg], updatedAt: new Date().toISOString() }
        : s
    ))
    setMessageInput('')
    setIsLoading(true)
    setError(null)
    setActiveAgentId(CHAT_AGENT_ID)

    try {
      const result = await callAIAgent(currentInput, CHAT_AGENT_ID, { session_id: activeSession.sessionId })

      const rawResult = result?.response?.result
      const answer = rawResult?.answer || rawResult?.result?.answer || result?.response?.message || 'I was unable to generate a response. Please try again.'
      const sources = Array.isArray(rawResult?.sources) ? rawResult.sources : Array.isArray(rawResult?.result?.sources) ? rawResult.result.sources : []
      const needsEscalation = rawResult?.needs_escalation || rawResult?.result?.needs_escalation || false
      const escalationReason = rawResult?.escalation_reason || rawResult?.result?.escalation_reason || ''

      const agentMsg: ChatMessage = {
        id: generateUUID(),
        role: 'agent',
        text: answer,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        sources,
        needsEscalation,
        escalationReason,
      }

      const newStatus = needsEscalation ? 'escalated' as const : 'active' as const

      setChatSessions(prev => prev.map(s =>
        s.id === activeChatId
          ? { ...s, messages: [...s.messages, agentMsg], status: newStatus, updatedAt: new Date().toISOString() }
          : s
      ))
    } catch (err) {
      setError('Failed to get response from agent. Please try again.')
    } finally {
      setIsLoading(false)
      setActiveAgentId(null)
    }
  }

  const resolveChat = () => {
    if (!activeChatId) return
    setChatSessions(prev => prev.map(s =>
      s.id === activeChatId ? { ...s, status: 'resolved' as const } : s
    ))

    const session = chatSessions.find(s => s.id === activeChatId)
    if (session) {
      const record: ConversationRecord = {
        id: generateUUID(),
        date: new Date().toISOString().split('T')[0],
        customer: session.customerName,
        channel: 'chat',
        duration: `${session.messages.length} msgs`,
        messageCount: session.messages.length,
        status: 'resolved',
        summary: session.messages[0]?.text?.substring(0, 80) || 'Chat conversation',
      }
      setConversationHistory(prev => [record, ...prev])
    }
  }

  const lastAgentSources = useMemo(() => {
    if (!activeSession) return []
    const agentMsgs = activeSession.messages.filter(m => m.role === 'agent')
    const lastMsg = agentMsgs[agentMsgs.length - 1]
    return Array.isArray(lastMsg?.sources) ? lastMsg.sources : []
  }, [activeSession])

  return (
    <div className="flex h-[calc(100vh-8rem)] gap-4">
      {/* Left: Sessions List */}
      <div className="w-72 flex-shrink-0 bg-card rounded-lg border border-border/40 flex flex-col shadow-sm">
        <div className="p-4 border-b border-border/30">
          <button onClick={startNewChat} className="w-full px-4 py-2.5 bg-primary text-primary-foreground rounded-lg text-sm font-sans font-medium hover:opacity-90 transition-opacity flex items-center justify-center gap-2">
            <FiMessageSquare size={14} /> New Conversation
          </button>
        </div>
        <div className="px-3 py-2 border-b border-border/30">
          <div className="relative">
            <FiSearch size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search conversations..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-muted/50 rounded-lg text-xs font-sans border-0 outline-none focus:ring-1 focus:ring-primary/30 text-foreground placeholder:text-muted-foreground"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {filteredSessions.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-xs font-sans text-muted-foreground">No conversations. Start a new one above.</p>
            </div>
          ) : (
            filteredSessions.map((sess) => (
              <button
                key={sess.id}
                onClick={() => { setActiveChatId(sess.id); setError(null) }}
                className={cn(
                  "w-full text-left p-3.5 border-b border-border/20 transition-colors font-sans",
                  activeChatId === sess.id ? 'bg-primary/10' : 'hover:bg-muted/40'
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium text-foreground truncate">{sess.customerName}</span>
                  <span className={cn("text-[10px] px-1.5 py-0.5 rounded-full border capitalize font-medium", getStatusColor(sess.status))}>{sess.status}</span>
                </div>
                <p className="text-xs text-muted-foreground truncate">{sess.messages[sess.messages.length - 1]?.text || 'No messages yet'}</p>
                <p className="text-[10px] text-muted-foreground/60 mt-1">{new Date(sess.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right: Chat Area */}
      <div className="flex-1 bg-card rounded-lg border border-border/40 flex flex-col shadow-sm min-w-0">
        {!activeSession ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <FiMessageSquare size={48} className="mx-auto text-muted-foreground/30 mb-4" />
              <h3 className="font-serif text-lg font-semibold text-foreground mb-2">Select a Conversation</h3>
              <p className="text-sm font-sans text-muted-foreground mb-4">Choose an existing conversation or start a new one.</p>
              <button onClick={startNewChat} className="px-5 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-sans font-medium hover:opacity-90 transition-opacity">
                Start New Chat
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Chat Header */}
            <div className="flex items-center justify-between p-4 border-b border-border/30 flex-shrink-0">
              <div>
                <h3 className="font-serif font-semibold text-foreground">{activeSession.customerName}</h3>
                <p className="text-xs font-sans text-muted-foreground">Session: {activeSession.sessionId.substring(0, 8)}... | {activeSession.messages.length} messages</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={cn("text-xs px-2 py-1 rounded-full border capitalize font-sans font-medium", getStatusColor(activeSession.status))}>{activeSession.status}</span>
                {activeSession.status === 'active' && (
                  <button onClick={resolveChat} className="px-3 py-1.5 text-xs bg-green-100 text-green-800 rounded-lg font-sans font-medium hover:bg-green-200 transition-colors border border-green-300">
                    Resolve
                  </button>
                )}
                <button onClick={() => setShowSources(!showSources)} className={cn("px-3 py-1.5 text-xs rounded-lg font-sans font-medium transition-colors border", showSources ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted text-muted-foreground border-border/40 hover:bg-muted/80')}>
                  <FiDatabase size={12} className="inline mr-1" />Sources
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {activeSession.messages.length === 0 && (
                <div className="text-center py-10">
                  <p className="text-sm font-sans text-muted-foreground">Type a message below to start the conversation.</p>
                </div>
              )}
              {activeSession.messages.map((msg) => (
                <div key={msg.id} className={cn("flex", msg.role === 'user' ? 'justify-start' : 'justify-end')}>
                  <div className={cn("max-w-[70%] rounded-lg px-4 py-3 shadow-sm", msg.role === 'user' ? 'bg-muted/70 text-foreground' : 'bg-primary text-primary-foreground')}>
                    <div className="text-sm font-sans">{renderMarkdown(msg.text)}</div>
                    <div className={cn("flex items-center gap-2 mt-2", msg.role === 'user' ? 'text-muted-foreground/60' : 'text-primary-foreground/70')}>
                      <span className="text-[10px]">{msg.timestamp}</span>
                      {msg.needsEscalation && (
                        <span className="text-[10px] px-1.5 py-0.5 bg-amber-200 text-amber-800 rounded font-medium flex items-center gap-1">
                          <FiAlertCircle size={10} /> Escalated
                        </span>
                      )}
                    </div>
                    {msg.escalationReason && (
                      <p className="mt-1.5 text-[11px] italic opacity-80">{msg.escalationReason}</p>
                    )}
                    {Array.isArray(msg.sources) && msg.sources.length > 0 && showSources && (
                      <div className="mt-2 pt-2 border-t border-white/20">
                        <p className="text-[10px] uppercase tracking-wider mb-1 opacity-60">Sources</p>
                        {msg.sources.map((src, idx) => (
                          <span key={idx} className="inline-block text-[10px] bg-white/15 rounded px-1.5 py-0.5 mr-1 mb-1">{src}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="flex justify-end">
                  <div className="bg-primary/80 text-primary-foreground rounded-lg px-4 py-3 flex items-center gap-2 shadow-sm">
                    <FiLoader size={14} className="animate-spin" />
                    <span className="text-sm font-sans">Agent is typing...</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Error Display */}
            {error && (
              <div className="mx-4 mb-2 px-3 py-2 bg-destructive/10 text-destructive rounded-lg text-xs font-sans flex items-center gap-2">
                <FiAlertCircle size={14} /> {error}
              </div>
            )}

            {/* Active Agent Indicator */}
            {activeAgentId && (
              <div className="mx-4 mb-2 px-3 py-1.5 bg-primary/10 rounded-lg text-xs font-sans text-primary flex items-center gap-2">
                <FiActivity size={12} className="animate-pulse" /> Chat Support Agent processing...
              </div>
            )}

            {/* Input */}
            <div className="p-4 border-t border-border/30 flex-shrink-0">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() } }}
                  placeholder="Type your message..."
                  disabled={isLoading || activeSession.status !== 'active'}
                  className="flex-1 px-4 py-2.5 bg-muted/50 border border-border/40 rounded-lg text-sm font-sans text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50"
                />
                <button
                  onClick={sendMessage}
                  disabled={!messageInput.trim() || isLoading || activeSession.status !== 'active'}
                  className="px-4 py-2.5 bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <FiSend size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Sources Panel */}
      {showSources && activeSession && (
        <div className="w-64 flex-shrink-0 bg-card rounded-lg border border-border/40 shadow-sm flex flex-col">
          <div className="p-4 border-b border-border/30 flex items-center justify-between">
            <h4 className="font-serif font-semibold text-sm text-foreground">KB Sources</h4>
            <button onClick={() => setShowSources(false)} className="p-1 hover:bg-muted rounded"><FiX size={14} /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            {lastAgentSources.length === 0 ? (
              <p className="text-xs font-sans text-muted-foreground">No sources referenced yet.</p>
            ) : (
              <div className="space-y-2">
                {lastAgentSources.map((src, idx) => (
                  <div key={idx} className="p-2.5 bg-muted/50 rounded-lg border border-border/30">
                    <div className="flex items-start gap-2">
                      <FiFile size={12} className="text-primary mt-0.5 flex-shrink-0" />
                      <span className="text-xs font-sans text-foreground">{src}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================================
// VOICE CONSOLE SCREEN
// ============================================================
function VoiceConsoleScreen({
  isCallActive, isConnecting, callDuration, voiceTranscripts, voiceThinking,
  onStartCall, onEndCall, isMuted, onToggleMute
}: {
  isCallActive: boolean
  isConnecting: boolean
  callDuration: number
  voiceTranscripts: VoiceTranscript[]
  voiceThinking: string | null
  onStartCall: () => void
  onEndCall: () => void
  isMuted: boolean
  onToggleMute: () => void
}) {
  const transcriptsEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    transcriptsEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [voiceTranscripts.length])

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-serif font-bold text-foreground mb-1">Voice Console</h2>
        <p className="text-sm font-sans text-muted-foreground">Real-time voice support powered by AI</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Call Control Panel */}
        <div className="lg:col-span-1">
          <div className="bg-card rounded-lg border border-border/40 shadow-sm p-6 text-center">
            <div className={cn("w-28 h-28 mx-auto rounded-full flex items-center justify-center mb-5 transition-all duration-500", isCallActive ? 'bg-green-100 shadow-lg shadow-green-200/50' : isConnecting ? 'bg-amber-100' : 'bg-muted')}>
              {isConnecting ? (
                <FiLoader size={40} className="text-amber-600 animate-spin" />
              ) : isCallActive ? (
                <div className="relative">
                  <FiPhone size={36} className="text-green-600" />
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-green-500 rounded-full animate-pulse" />
                </div>
              ) : (
                <FiPhone size={36} className="text-muted-foreground" />
              )}
            </div>

            <h3 className="font-serif font-semibold text-lg text-foreground mb-1">
              {isConnecting ? 'Connecting...' : isCallActive ? 'Call Active' : 'Ready to Call'}
            </h3>
            {isCallActive && (
              <p className="text-2xl font-mono text-primary font-bold mb-4">{formatDuration(callDuration)}</p>
            )}
            {!isCallActive && !isConnecting && (
              <p className="text-sm font-sans text-muted-foreground mb-4">Press the button below to start a voice support session.</p>
            )}

            <div className="flex items-center justify-center gap-3 mt-4">
              {!isCallActive && !isConnecting ? (
                <button onClick={onStartCall} className="px-6 py-3 bg-green-600 text-white rounded-full font-sans font-medium text-sm hover:bg-green-700 transition-colors flex items-center gap-2 shadow-lg shadow-green-200/50">
                  <FiPhoneCall size={18} /> Start Call
                </button>
              ) : (
                <>
                  <button onClick={onToggleMute} disabled={!isCallActive} className={cn("p-3 rounded-full transition-colors", isMuted ? 'bg-amber-100 text-amber-700 hover:bg-amber-200' : 'bg-muted text-foreground hover:bg-muted/80')}>
                    {isMuted ? <FiMicOff size={18} /> : <FiMic size={18} />}
                  </button>
                  <button onClick={onEndCall} className="px-6 py-3 bg-destructive text-destructive-foreground rounded-full font-sans font-medium text-sm hover:opacity-90 transition-opacity flex items-center gap-2 shadow-lg">
                    <FiPhoneOff size={18} /> End Call
                  </button>
                </>
              )}
            </div>

            {/* Audio waveform visualization */}
            {isCallActive && (
              <div className="flex items-center justify-center gap-1 mt-5 h-8">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div key={i} className="w-1 bg-primary rounded-full animate-pulse" style={{ height: `${12 + Math.sin(i * 0.8) * 12}px`, animationDelay: `${i * 0.1}s`, animationDuration: `${0.5 + (i % 3) * 0.2}s` }} />
                ))}
              </div>
            )}
          </div>

          {/* Voice Agent Info */}
          <div className="bg-card rounded-lg border border-border/40 shadow-sm p-5 mt-4">
            <h4 className="font-serif font-semibold text-sm text-foreground mb-3">Agent Information</h4>
            <div className="space-y-2 text-xs font-sans">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Agent</span>
                <span className="text-foreground font-medium">Voice Support Agent</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Language</span>
                <span className="text-foreground font-medium">English</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Voice</span>
                <span className="text-foreground font-medium">Sage</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Status</span>
                <span className={cn("font-medium", isCallActive ? 'text-green-600' : 'text-muted-foreground')}>{isCallActive ? 'Active' : 'Idle'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Transcript Panel */}
        <div className="lg:col-span-2 bg-card rounded-lg border border-border/40 shadow-sm flex flex-col" style={{ minHeight: '500px' }}>
          <div className="p-4 border-b border-border/30 flex items-center justify-between flex-shrink-0">
            <h4 className="font-serif font-semibold text-foreground flex items-center gap-2">
              <FiVolume2 size={16} /> Live Transcript
            </h4>
            {voiceTranscripts.length > 0 && (
              <span className="text-xs font-sans text-muted-foreground">{voiceTranscripts.length} entries</span>
            )}
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {voiceTranscripts.length === 0 && !isCallActive && (
              <div className="flex items-center justify-center h-full">
                <div className="text-center py-16">
                  <FiVolume2 size={40} className="mx-auto text-muted-foreground/30 mb-4" />
                  <p className="text-sm font-sans text-muted-foreground">Transcripts will appear here during a voice call.</p>
                </div>
              </div>
            )}
            {voiceTranscripts.length === 0 && isCallActive && (
              <div className="text-center py-8">
                <p className="text-sm font-sans text-muted-foreground">Listening... Speak to start the conversation.</p>
              </div>
            )}
            {voiceTranscripts.map((t, idx) => (
              <div key={idx} className={cn("flex", t.role === 'user' ? 'justify-start' : 'justify-end')}>
                <div className={cn("max-w-[75%] rounded-lg px-4 py-2.5 shadow-sm", t.role === 'user' ? 'bg-muted/70 text-foreground' : 'bg-primary text-primary-foreground')}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-sans font-medium uppercase tracking-wider opacity-70">{t.role === 'user' ? 'You' : 'Agent'}</span>
                    <span className="text-[10px] opacity-50">{t.time}</span>
                  </div>
                  <p className="text-sm font-sans">{t.text}</p>
                </div>
              </div>
            ))}
            {voiceThinking && (
              <div className="flex justify-end">
                <div className="bg-primary/80 text-primary-foreground rounded-lg px-4 py-2.5 flex items-center gap-2 shadow-sm">
                  <FiLoader size={14} className="animate-spin" />
                  <span className="text-sm font-sans">{voiceThinking}</span>
                </div>
              </div>
            )}
            <div ref={transcriptsEndRef} />
          </div>
        </div>
      </div>
    </div>
  )
}

// ============================================================
// HISTORY SCREEN
// ============================================================
function HistoryScreen({ conversationHistory, chatSessions }: {
  conversationHistory: ConversationRecord[]
  chatSessions: ChatSession[]
}) {
  const [channelFilter, setChannelFilter] = useState<'all' | 'chat' | 'voice'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'resolved' | 'escalated'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedRecord, setSelectedRecord] = useState<ConversationRecord | null>(null)

  const allRecords = useMemo(() => {
    const fromSessions: ConversationRecord[] = chatSessions.map(s => ({
      id: s.id,
      date: s.createdAt.split('T')[0],
      customer: s.customerName,
      channel: s.channel,
      duration: s.channel === 'chat' ? `${s.messages.length} msgs` : '0:00',
      messageCount: s.messages.length,
      status: s.status,
      summary: s.messages[0]?.text?.substring(0, 80) || 'No messages',
    }))
    const combined = [...fromSessions]
    conversationHistory.forEach(cr => {
      if (!combined.find(r => r.id === cr.id)) {
        combined.push(cr)
      }
    })
    return combined
  }, [chatSessions, conversationHistory])

  const filtered = allRecords.filter(r => {
    if (channelFilter !== 'all' && r.channel !== channelFilter) return false
    if (statusFilter !== 'all' && r.status !== statusFilter) return false
    if (searchQuery && !r.customer.toLowerCase().includes(searchQuery.toLowerCase()) && !r.summary.toLowerCase().includes(searchQuery.toLowerCase())) return false
    return true
  })

  const selectedSession = selectedRecord ? chatSessions.find(s => s.id === selectedRecord.id) : null

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-serif font-bold text-foreground mb-1">Conversation History</h2>
        <p className="text-sm font-sans text-muted-foreground">Browse and review past support interactions</p>
      </div>

      {/* Filters */}
      <div className="bg-card rounded-lg border border-border/40 shadow-sm p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <FiSearch size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by customer or summary..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-muted/50 rounded-lg text-sm font-sans border border-border/30 outline-none focus:ring-2 focus:ring-primary/30 text-foreground placeholder:text-muted-foreground"
            />
          </div>
          <div className="flex items-center gap-1 bg-muted/50 rounded-lg p-0.5 border border-border/30">
            {(['all', 'chat', 'voice'] as const).map(ch => (
              <button key={ch} onClick={() => setChannelFilter(ch)} className={cn("px-3 py-1.5 text-xs font-sans font-medium rounded-md transition-colors capitalize", channelFilter === ch ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
                {ch === 'all' ? 'All' : ch === 'chat' ? 'Chat' : 'Voice'}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 bg-muted/50 rounded-lg p-0.5 border border-border/30">
            {(['all', 'active', 'resolved', 'escalated'] as const).map(st => (
              <button key={st} onClick={() => setStatusFilter(st)} className={cn("px-3 py-1.5 text-xs font-sans font-medium rounded-md transition-colors capitalize", statusFilter === st ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-card rounded-lg border border-border/40 shadow-sm overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <FiClock size={32} className="mx-auto text-muted-foreground/30 mb-3" />
            <p className="text-sm font-sans text-muted-foreground">No conversations match your filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm font-sans">
              <thead>
                <tr className="border-b border-border/30 bg-muted/30">
                  <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Date</th>
                  <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Customer</th>
                  <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Channel</th>
                  <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Duration</th>
                  <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Status</th>
                  <th className="text-left px-5 py-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Summary</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((rec) => (
                  <tr key={rec.id} onClick={() => setSelectedRecord(selectedRecord?.id === rec.id ? null : rec)} className="border-b border-border/20 hover:bg-muted/30 transition-colors cursor-pointer">
                    <td className="px-5 py-3 text-muted-foreground">{rec.date}</td>
                    <td className="px-5 py-3 font-medium text-foreground">{rec.customer}</td>
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        {rec.channel === 'chat' ? <FiMessageSquare size={14} /> : <FiPhone size={14} />}
                        {rec.channel === 'chat' ? 'Chat' : 'Voice'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">{rec.duration}</td>
                    <td className="px-5 py-3">
                      <span className={cn("text-xs px-2 py-0.5 rounded-full border font-medium capitalize", getStatusColor(rec.status))}>{rec.status}</span>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground max-w-[200px] truncate">{rec.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail Panel */}
      {selectedRecord && selectedSession && (
        <div className="bg-card rounded-lg border border-border/40 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h4 className="font-serif font-semibold text-foreground">Conversation Detail - {selectedRecord.customer}</h4>
            <button onClick={() => setSelectedRecord(null)} className="p-1 hover:bg-muted rounded"><FiX size={16} /></button>
          </div>
          <div className="space-y-3 max-h-80 overflow-y-auto">
            {selectedSession.messages.map((msg) => (
              <div key={msg.id} className={cn("flex", msg.role === 'user' ? 'justify-start' : 'justify-end')}>
                <div className={cn("max-w-[70%] rounded-lg px-4 py-2.5 shadow-sm", msg.role === 'user' ? 'bg-muted/70 text-foreground' : 'bg-primary text-primary-foreground')}>
                  <p className="text-sm font-sans">{msg.text}</p>
                  <span className="text-[10px] opacity-50 mt-1 block">{msg.timestamp}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================================
// SETTINGS SCREEN
// ============================================================
function SettingsScreen({ settings, setSettings }: {
  settings: SettingsState
  setSettings: React.Dispatch<React.SetStateAction<SettingsState>>
}) {
  const { documents, loading: kbLoading, error: kbError, fetchDocuments, uploadDocument, removeDocuments, crawlSite } = useRAGKnowledgeBase()
  const [crawlUrl, setCrawlUrl] = useState('')
  const [uploadStatus, setUploadStatus] = useState<string | null>(null)
  const [crawlStatus, setCrawlStatus] = useState<string | null>(null)
  const [deleteStatus, setDeleteStatus] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const hasFetched = useRef(false)

  useEffect(() => {
    if (!hasFetched.current) {
      hasFetched.current = true
      fetchDocuments(RAG_ID)
    }
  }, [fetchDocuments])

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const validation = validateFile(file)
    if (!validation.valid) {
      setUploadStatus(validation.error || 'Invalid file type')
      return
    }

    setUploadStatus('Uploading and training document...')
    const result = await uploadDocument(RAG_ID, file)
    if (result.success) {
      setUploadStatus('Document uploaded and trained successfully.')
    } else {
      setUploadStatus(result.error || 'Upload failed')
    }

    if (fileInputRef.current) fileInputRef.current.value = ''
    setTimeout(() => setUploadStatus(null), 5000)
  }

  const handleCrawl = async () => {
    if (!crawlUrl.trim()) return
    setCrawlStatus('Crawling website...')
    const result = await crawlSite(RAG_ID, crawlUrl.trim())
    if (result.success) {
      setCrawlStatus('Website crawled and indexed successfully.')
      setCrawlUrl('')
      await fetchDocuments(RAG_ID)
    } else {
      setCrawlStatus(result.error || 'Crawl failed')
    }
    setTimeout(() => setCrawlStatus(null), 5000)
  }

  const handleDeleteDoc = async (fileName: string) => {
    setDeleteStatus(`Deleting ${fileName}...`)
    const result = await removeDocuments(RAG_ID, [fileName])
    if (result.success) {
      setDeleteStatus('Document deleted successfully.')
    } else {
      setDeleteStatus(result.error || 'Delete failed')
    }
    setTimeout(() => setDeleteStatus(null), 5000)
  }

  const docList = Array.isArray(documents) ? documents : []

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h2 className="text-2xl font-serif font-bold text-foreground mb-1">Settings</h2>
        <p className="text-sm font-sans text-muted-foreground">Configure agents, knowledge base, and channel settings</p>
      </div>

      {/* Knowledge Base Management */}
      <div className="bg-card rounded-lg border border-border/40 shadow-sm">
        <div className="p-5 border-b border-border/30">
          <h3 className="font-serif font-semibold text-foreground flex items-center gap-2"><FiDatabase size={16} className="text-primary" /> Knowledge Base Management</h3>
          <p className="text-xs font-sans text-muted-foreground mt-1">Upload documents or crawl websites to build your knowledge base.</p>
        </div>
        <div className="p-5 space-y-5">
          {/* Upload */}
          <div>
            <label className="text-sm font-sans font-medium text-foreground mb-2 block">Upload Document</label>
            <div className="flex items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt"
                onChange={handleFileUpload}
                className="hidden"
                id="kb-file-upload"
              />
              <button onClick={() => fileInputRef.current?.click()} disabled={kbLoading} className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-sans font-medium hover:opacity-90 transition-opacity disabled:opacity-50">
                {kbLoading ? <FiLoader size={14} className="animate-spin" /> : <FiUpload size={14} />}
                Choose File
              </button>
              <span className="text-xs font-sans text-muted-foreground">Supported: PDF, DOCX, TXT</span>
            </div>
            {uploadStatus && (
              <div className={cn("mt-2 px-3 py-2 rounded-lg text-xs font-sans flex items-center gap-2", uploadStatus.includes('successfully') ? 'bg-green-100 text-green-800' : uploadStatus.includes('...') ? 'bg-blue-100 text-blue-800' : 'bg-destructive/10 text-destructive')}>
                {uploadStatus.includes('successfully') ? <FiCheckCircle size={12} /> : uploadStatus.includes('...') ? <FiLoader size={12} className="animate-spin" /> : <FiAlertCircle size={12} />}
                {uploadStatus}
              </div>
            )}
          </div>

          {/* Crawl Website */}
          <div>
            <label className="text-sm font-sans font-medium text-foreground mb-2 block">Crawl Website</label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <FiGlobe size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="url"
                  value={crawlUrl}
                  onChange={(e) => setCrawlUrl(e.target.value)}
                  placeholder="https://example.com/docs"
                  className="w-full pl-9 pr-3 py-2 bg-muted/50 border border-border/30 rounded-lg text-sm font-sans outline-none focus:ring-2 focus:ring-primary/30 text-foreground placeholder:text-muted-foreground"
                />
              </div>
              <button onClick={handleCrawl} disabled={kbLoading || !crawlUrl.trim()} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-sans font-medium hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-2">
                {kbLoading ? <FiLoader size={14} className="animate-spin" /> : <FiGlobe size={14} />}
                Crawl
              </button>
            </div>
            {crawlStatus && (
              <div className={cn("mt-2 px-3 py-2 rounded-lg text-xs font-sans flex items-center gap-2", crawlStatus.includes('successfully') ? 'bg-green-100 text-green-800' : crawlStatus.includes('...') ? 'bg-blue-100 text-blue-800' : 'bg-destructive/10 text-destructive')}>
                {crawlStatus.includes('successfully') ? <FiCheckCircle size={12} /> : crawlStatus.includes('...') ? <FiLoader size={12} className="animate-spin" /> : <FiAlertCircle size={12} />}
                {crawlStatus}
              </div>
            )}
          </div>

          {/* Documents List */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-sans font-medium text-foreground">Indexed Documents</label>
              <button onClick={() => fetchDocuments(RAG_ID)} className="text-xs font-sans text-primary hover:underline flex items-center gap-1"><FiRefreshCw size={12} /> Refresh</button>
            </div>
            {kbError && (
              <div className="px-3 py-2 bg-destructive/10 text-destructive rounded-lg text-xs font-sans flex items-center gap-2 mb-2">
                <FiAlertCircle size={12} /> {kbError}
              </div>
            )}
            {deleteStatus && (
              <div className={cn("px-3 py-2 rounded-lg text-xs font-sans flex items-center gap-2 mb-2", deleteStatus.includes('successfully') ? 'bg-green-100 text-green-800' : deleteStatus.includes('...') ? 'bg-blue-100 text-blue-800' : 'bg-destructive/10 text-destructive')}>
                {deleteStatus.includes('successfully') ? <FiCheckCircle size={12} /> : deleteStatus.includes('...') ? <FiLoader size={12} className="animate-spin" /> : <FiAlertCircle size={12} />}
                {deleteStatus}
              </div>
            )}
            {kbLoading && docList.length === 0 ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="animate-pulse bg-muted rounded-lg h-12" />
                ))}
              </div>
            ) : docList.length === 0 ? (
              <div className="p-6 bg-muted/30 rounded-lg text-center">
                <FiFile size={24} className="mx-auto text-muted-foreground/40 mb-2" />
                <p className="text-xs font-sans text-muted-foreground">No documents indexed. Upload a file or crawl a website to get started.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {docList.map((doc, idx) => (
                  <div key={doc?.id || idx} className="flex items-center justify-between p-3 bg-muted/30 rounded-lg border border-border/20">
                    <div className="flex items-center gap-3">
                      <FiFile size={16} className="text-primary flex-shrink-0" />
                      <div>
                        <p className="text-sm font-sans font-medium text-foreground">{doc?.fileName ?? 'Unknown'}</p>
                        <p className="text-[10px] font-sans text-muted-foreground">{doc?.fileType ? doc.fileType.toUpperCase() : ''} {doc?.status ? `| ${doc.status}` : ''}</p>
                      </div>
                    </div>
                    <button onClick={() => handleDeleteDoc(doc?.fileName ?? '')} disabled={kbLoading || !doc?.fileName} className="p-2 text-destructive hover:bg-destructive/10 rounded-lg transition-colors disabled:opacity-50">
                      <FiTrash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Agent Behavior */}
      <div className="bg-card rounded-lg border border-border/40 shadow-sm">
        <div className="p-5 border-b border-border/30">
          <h3 className="font-serif font-semibold text-foreground flex items-center gap-2"><FiUsers size={16} className="text-primary" /> Agent Behavior</h3>
        </div>
        <div className="p-5 space-y-5">
          <div>
            <label className="text-sm font-sans font-medium text-foreground mb-2 block">Response Tone</label>
            <div className="flex items-center gap-4">
              <span className="text-xs font-sans text-muted-foreground w-16">Formal</span>
              <input
                type="range"
                min="0"
                max="100"
                value={settings.tone}
                onChange={(e) => setSettings(prev => ({ ...prev, tone: parseInt(e.target.value) }))}
                className="flex-1 accent-primary"
              />
              <span className="text-xs font-sans text-muted-foreground w-16 text-right">Friendly</span>
            </div>
            <p className="text-xs font-sans text-muted-foreground mt-1">Current: {settings.tone < 33 ? 'Formal' : settings.tone < 66 ? 'Balanced' : 'Friendly'}</p>
          </div>
          <div>
            <label className="text-sm font-sans font-medium text-foreground mb-2 block">Greeting Message</label>
            <textarea
              value={settings.greeting}
              onChange={(e) => setSettings(prev => ({ ...prev, greeting: e.target.value }))}
              rows={3}
              className="w-full px-4 py-3 bg-muted/50 border border-border/30 rounded-lg text-sm font-sans outline-none focus:ring-2 focus:ring-primary/30 text-foreground placeholder:text-muted-foreground resize-none"
              placeholder="Enter a default greeting message for the agents..."
            />
          </div>
        </div>
      </div>

      {/* Channel Configuration */}
      <div className="bg-card rounded-lg border border-border/40 shadow-sm">
        <div className="p-5 border-b border-border/30">
          <h3 className="font-serif font-semibold text-foreground flex items-center gap-2"><FiFilter size={16} className="text-primary" /> Channel Configuration</h3>
        </div>
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
            <div className="flex items-center gap-3">
              <FiMessageSquare size={18} className="text-primary" />
              <div>
                <p className="text-sm font-sans font-medium text-foreground">Chat Channel</p>
                <p className="text-xs font-sans text-muted-foreground">Text-based customer support</p>
              </div>
            </div>
            <button
              onClick={() => setSettings(prev => ({ ...prev, chatEnabled: !prev.chatEnabled }))}
              className={cn("w-12 h-6 rounded-full transition-colors relative", settings.chatEnabled ? 'bg-green-500' : 'bg-muted-foreground/30')}
            >
              <span className={cn("absolute w-5 h-5 bg-white rounded-full top-0.5 transition-transform shadow-sm", settings.chatEnabled ? 'left-[26px]' : 'left-0.5')} />
            </button>
          </div>
          <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
            <div className="flex items-center gap-3">
              <FiPhone size={18} className="text-primary" />
              <div>
                <p className="text-sm font-sans font-medium text-foreground">Voice Channel</p>
                <p className="text-xs font-sans text-muted-foreground">Real-time voice support calls</p>
              </div>
            </div>
            <button
              onClick={() => setSettings(prev => ({ ...prev, voiceEnabled: !prev.voiceEnabled }))}
              className={cn("w-12 h-6 rounded-full transition-colors relative", settings.voiceEnabled ? 'bg-green-500' : 'bg-muted-foreground/30')}
            >
              <span className={cn("absolute w-5 h-5 bg-white rounded-full top-0.5 transition-transform shadow-sm", settings.voiceEnabled ? 'left-[26px]' : 'left-0.5')} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ============================================================
// MAIN PAGE COMPONENT
// ============================================================
export default function Page() {
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sampleMode, setSampleMode] = useState(false)

  const [chatSessions, setChatSessions] = useState<ChatSession[]>([])
  const [activeChatId, setActiveChatId] = useState<string | null>(null)
  const [conversationHistory, setConversationHistory] = useState<ConversationRecord[]>([])

  const [isCallActive, setIsCallActive] = useState(false)
  const [isConnecting, setIsConnecting] = useState(false)
  const [callDuration, setCallDuration] = useState(0)
  const [voiceTranscripts, setVoiceTranscripts] = useState<VoiceTranscript[]>([])
  const [voiceThinking, setVoiceThinking] = useState<string | null>(null)
  const [isMuted, setIsMuted] = useState(false)
  const isMutedRef = useRef(false)
  const wsRef = useRef<WebSocket | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const nextPlayTimeRef = useRef(0)
  const sampleRateRef = useRef(24000)
  const callTimerRef = useRef<NodeJS.Timeout | null>(null)

  const [settings, setSettings] = useState<SettingsState>({
    tone: 50,
    greeting: 'Hello! Welcome to our support center. How can I assist you today?',
    chatEnabled: true,
    voiceEnabled: true,
  })

  useEffect(() => {
    if (sampleMode) {
      setChatSessions(SAMPLE_CHAT_SESSIONS)
      setConversationHistory(SAMPLE_HISTORY)
      setActiveChatId(SAMPLE_CHAT_SESSIONS[0].id)
    } else {
      setChatSessions([])
      setConversationHistory([])
      setActiveChatId(null)
    }
  }, [sampleMode])

  useEffect(() => {
    isMutedRef.current = isMuted
  }, [isMuted])

  const startCall = useCallback(async () => {
    setIsConnecting(true)
    setVoiceTranscripts([])
    setVoiceThinking(null)
    try {
      const res = await fetch('https://voice-sip.studio.lyzr.ai/session/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: VOICE_AGENT_ID }),
      })
      const data = await res.json()
      const wsUrl = data.wsUrl
      const sampleRate = data.audioConfig?.sampleRate || 24000
      sampleRateRef.current = sampleRate

      const audioContext = new AudioContext({ sampleRate })
      audioContextRef.current = audioContext
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { sampleRate: { ideal: sampleRate }, channelCount: 1, echoCancellation: true, noiseSuppression: true }
      })
      streamRef.current = stream
      const source = audioContext.createMediaStreamSource(stream)
      const processor = audioContext.createScriptProcessor(4096, 1, 1)
      processorRef.current = processor

      const silentGain = audioContext.createGain()
      silentGain.gain.value = 0
      silentGain.connect(audioContext.destination)
      source.connect(processor)
      processor.connect(silentGain)

      const ws = new WebSocket(wsUrl)
      wsRef.current = ws

      ws.onopen = () => {
        setIsCallActive(true)
        setIsConnecting(false)
        const startTime = Date.now()
        callTimerRef.current = setInterval(() => {
          setCallDuration(Math.floor((Date.now() - startTime) / 1000))
        }, 1000)
      }

      processor.onaudioprocess = (e) => {
        if (ws.readyState !== WebSocket.OPEN) return
        if (isMutedRef.current) return
        const inputData = e.inputBuffer.getChannelData(0)
        const pcm16 = new Int16Array(inputData.length)
        for (let i = 0; i < inputData.length; i++) {
          const s = Math.max(-1, Math.min(1, inputData[i]))
          pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF
        }
        const uint8 = new Uint8Array(pcm16.buffer)
        let binary = ''
        for (let i = 0; i < uint8.length; i++) binary += String.fromCharCode(uint8[i])
        const base64 = btoa(binary)
        ws.send(JSON.stringify({ type: 'audio', audio: base64, sampleRate }))
      }

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          if (msg.type === 'audio' && msg.audio) {
            const binaryStr = atob(msg.audio)
            const bytes = new Uint8Array(binaryStr.length)
            for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i)
            const pcm16Data = new Int16Array(bytes.buffer)
            const float32 = new Float32Array(pcm16Data.length)
            for (let i = 0; i < pcm16Data.length; i++) float32[i] = pcm16Data[i] / 0x8000

            const playCtx = audioContextRef.current
            if (playCtx) {
              const buffer = playCtx.createBuffer(1, float32.length, sampleRateRef.current)
              buffer.getChannelData(0).set(float32)
              const sourceNode = playCtx.createBufferSource()
              sourceNode.buffer = buffer
              sourceNode.connect(playCtx.destination)
              const now = playCtx.currentTime
              const startAt = Math.max(now, nextPlayTimeRef.current)
              sourceNode.start(startAt)
              nextPlayTimeRef.current = startAt + buffer.duration
            }
          } else if (msg.type === 'transcript') {
            setVoiceTranscripts(prev => [...prev, {
              role: msg.role || 'agent',
              text: msg.text || msg.transcript || '',
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
            }])
          } else if (msg.type === 'thinking') {
            setVoiceThinking(msg.text || msg.message || 'Processing...')
          } else if (msg.type === 'clear') {
            setVoiceThinking(null)
          } else if (msg.type === 'error') {
            console.error('Voice error:', msg)
          }
        } catch (err) {
          console.error('Error processing voice message:', err)
        }
      }

      ws.onerror = () => {
        setIsConnecting(false)
        setIsCallActive(false)
      }

      ws.onclose = () => {
        setIsCallActive(false)
        setIsConnecting(false)
        if (callTimerRef.current) clearInterval(callTimerRef.current)
      }
    } catch (err) {
      console.error('Failed to start call:', err)
      setIsConnecting(false)
    }
  }, [])

  const endCall = useCallback(() => {
    if (wsRef.current) { wsRef.current.close(); wsRef.current = null }
    if (processorRef.current) { processorRef.current.disconnect(); processorRef.current = null }
    if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null }
    if (audioContextRef.current) { audioContextRef.current.close(); audioContextRef.current = null }
    if (callTimerRef.current) { clearInterval(callTimerRef.current); callTimerRef.current = null }
    nextPlayTimeRef.current = 0
    setIsCallActive(false)
    setIsConnecting(false)

    if (callDuration > 0 || voiceTranscripts.length > 0) {
      const record: ConversationRecord = {
        id: generateUUID(),
        date: new Date().toISOString().split('T')[0],
        customer: 'Voice Caller',
        channel: 'voice',
        duration: formatDuration(callDuration),
        messageCount: voiceTranscripts.length,
        status: 'resolved',
        summary: voiceTranscripts[0]?.text?.substring(0, 80) || 'Voice call',
      }
      setConversationHistory(prev => [record, ...prev])
    }

    setCallDuration(0)
  }, [callDuration, voiceTranscripts])

  const toggleMute = useCallback(() => {
    setIsMuted(prev => !prev)
  }, [])

  useEffect(() => {
    return () => {
      if (wsRef.current) wsRef.current.close()
      if (processorRef.current) processorRef.current.disconnect()
      if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop())
      if (audioContextRef.current) audioContextRef.current.close()
      if (callTimerRef.current) clearInterval(callTimerRef.current)
    }
  }, [])

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        isMobileOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <main className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Top Bar */}
        <header className="h-16 flex items-center justify-between px-6 border-b border-border/40 bg-card flex-shrink-0">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 hover:bg-muted rounded-lg">
              <FiMenu size={20} />
            </button>
            <h2 className="font-serif text-lg font-semibold text-foreground capitalize">{activeTab}</h2>
          </div>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <span className="text-xs font-sans text-muted-foreground">Sample Data</span>
              <button
                onClick={() => setSampleMode(!sampleMode)}
                className={cn("w-10 h-5 rounded-full transition-colors relative", sampleMode ? 'bg-primary' : 'bg-muted-foreground/30')}
              >
                <span className={cn("absolute w-4 h-4 bg-white rounded-full top-0.5 transition-transform shadow-sm", sampleMode ? 'left-[22px]' : 'left-0.5')} />
              </button>
            </label>
          </div>
        </header>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'dashboard' && (
            <DashboardScreen
              chatSessions={chatSessions}
              isCallActive={isCallActive}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'chat' && (
            <ChatConsoleScreen
              chatSessions={chatSessions}
              setChatSessions={setChatSessions}
              activeChatId={activeChatId}
              setActiveChatId={setActiveChatId}
              conversationHistory={conversationHistory}
              setConversationHistory={setConversationHistory}
            />
          )}

          {activeTab === 'voice' && (
            <VoiceConsoleScreen
              isCallActive={isCallActive}
              isConnecting={isConnecting}
              callDuration={callDuration}
              voiceTranscripts={voiceTranscripts}
              voiceThinking={voiceThinking}
              onStartCall={startCall}
              onEndCall={endCall}
              isMuted={isMuted}
              onToggleMute={toggleMute}
            />
          )}

          {activeTab === 'history' && (
            <HistoryScreen
              conversationHistory={conversationHistory}
              chatSessions={chatSessions}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsScreen
              settings={settings}
              setSettings={setSettings}
            />
          )}
        </div>
      </main>
    </div>
  )
}
