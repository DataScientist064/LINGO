export type MeetingKind = 'instant' | 'scheduled' | 'later';
export type MeetingStatus = 'live' | 'upcoming' | 'ended';
export interface IceConfig { iceServers: { urls: string }[] }
export interface RoomSettings { locked: boolean; waitingRoom: boolean; allowChat: boolean; allowScreenShare: boolean; allowReactions: boolean }
export interface MeetingSummary extends RoomSettings {
  code: string; title: string; description: string; hostName: string; kind: MeetingKind; scheduledFor: string | null;
  durationMinutes: number; invitees: string[]; requiresPasscode: boolean; notes: string; createdAt: string;
  endedAt: string | null; activeCount: number; peakParticipants: number; status: MeetingStatus; hostToken?: string;
}
export interface ParticipantState {
  id: string; name: string; avatarColor: string; isHost: boolean; isMuted: boolean; isCameraOff: boolean;
  isScreenSharing: boolean; handRaisedAt: number | null; isSpeaking: boolean; joinedAt: string;
}
export interface WaitingGuest { id: string; name: string; avatarColor: string; requestedAt: string }
export interface ChatMessage { id: string; meetingCode: string; senderId: string; senderName: string; senderColor: string; text: string; createdAt: string }
export interface Poll { id: string; question: string; options: { id: string; label: string; votes: string[] }[]; createdBy: string; createdAt: string; closed: boolean }
export interface QuestionItem { id: string; text: string; authorId: string; authorName: string; upvotes: string[]; answered: boolean; createdAt: string }
export interface WhiteboardStroke { id: string; points: { x: number; y: number }[]; color: string; width: number; tool: 'pen' | 'highlighter' | 'eraser'; authorId: string }
