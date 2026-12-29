import { useImageUrl } from '../media/api/mediaApi';
import { useMemberPhotoId } from './api/memberPhotos';

/**
 * The inside of a member's round avatar in the signed-in shell (profile v1, reading 15): their
 * photo, cropped to the circle and decorative, or the initials while there is none, while it
 * loads or when it cannot be read.
 */
export function MemberAvatarPhoto({ nickname, initials }: { readonly nickname: string; readonly initials: string }) {
  const photoUrl = useImageUrl(useMemberPhotoId(nickname));

  return photoUrl === null ? initials : <img src={photoUrl} alt="" className="size-full object-cover" />;
}
