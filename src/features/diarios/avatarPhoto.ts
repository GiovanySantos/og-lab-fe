import { type ReactNode, createContext } from 'react';

/** What a round avatar draws inside: the member's photo, or the initials it is given. */
export type AvatarPhoto = (avatar: { readonly nickname: string; readonly initials: string }) => ReactNode;

/**
 * What every `NicknameAvatar` draws inside. The signed-in shell gives the members' photos
 * (profile v1, reading 15); outside it, the initials alone, so the public pages neither show a
 * photo (reading 13) nor load the code that reads one with the session's token.
 */
export const AvatarPhotoContext = createContext<AvatarPhoto>(({ initials }) => initials);
