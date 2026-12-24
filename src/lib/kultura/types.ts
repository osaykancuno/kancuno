// What the page and the server of KULTURA say to each other.
export const MAX_WORKS = 3 // for each wallet that holds a K1N0, however many it holds
export const NAME_MAX = 32
export const X_HANDLE = /^[A-Za-z0-9_]{1,15}$/
export const REASONS = { stolen: 'Not made by this artist', unsafe: 'Not suitable for everyone', other: 'Something else' } as const
export type Reason = keyof typeof REASONS

/** w, h: the picture's own size; colour: its main colour, shown until it arrives */
export interface Work { id: string; url: string; platform: string; title: string; w: number; h: number; colour: string; at: number }
export interface ArtistCard { key: string; name: string; x: string }
/** A work on the wall. The artist's wallet is never part of it: only who asks for it shows what else is theirs (Tie, kin.ts) */
export interface WallWork extends Work { artist: ArtistCard }
export interface MyWork extends Work { off?: 1 } // off: taken down by THE K.LAB
/** tie: my K1N0 and my skins are shown next to my works. artist: approved by THE K.LAB, here with or without a K1N0 */
export interface Shelf { name: string; x: string; tie: boolean; works: MyWork[] }
export interface Me extends Shelf { account: string; holder: boolean; artist: boolean; keeper: boolean }
type Reports = Partial<Record<Reason, number>>
export interface DeskWork extends WallWork { off?: 1; wallet: string; reports: Reports }
/** A K1N0 ('k12') or a skin ('s3') someone reported, or the keeper shows plain */
export interface DeskPiece { piece: string; name: string; plain: boolean; reports: Reports }
export interface Desk { works: DeskWork[]; pieces: DeskPiece[] }

export const API = '/klab/kultura/api'
export const picture = (id: string, size: 's' | 'l') => `${API}/image/${id}/${size}`
