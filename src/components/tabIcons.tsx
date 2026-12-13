/** Dock glyphs in Phosphor (MIT): filled when the tab is active, regular outline otherwise, like iOS tab bars. */
import type { Icon } from '@phosphor-icons/react/dist/lib/types';
import { Barbell } from '@phosphor-icons/react/Barbell';
import { ChatCircle } from '@phosphor-icons/react/ChatCircle';
import { ChatsCircle } from '@phosphor-icons/react/ChatsCircle';
import { FilmSlate } from '@phosphor-icons/react/FilmSlate';
import { FolderSimple } from '@phosphor-icons/react/FolderSimple';
import { Graph } from '@phosphor-icons/react/Graph';
import { House } from '@phosphor-icons/react/House';
import { MusicNotes } from '@phosphor-icons/react/MusicNotes';
import { NotePencil } from '@phosphor-icons/react/NotePencil';
import { Planet } from '@phosphor-icons/react/Planet';
import { Shapes } from '@phosphor-icons/react/Shapes';
import { Sparkle } from '@phosphor-icons/react/Sparkle';
import { SquaresFour } from '@phosphor-icons/react/SquaresFour';
import { TerminalWindow } from '@phosphor-icons/react/TerminalWindow';
import { Toolbox } from '@phosphor-icons/react/Toolbox';
import { UserCircle } from '@phosphor-icons/react/UserCircle';
import { UsersThree } from '@phosphor-icons/react/UsersThree';

/** tab ids (TabBar TabId) plus the three spaces (casa/social/void) */
export const TAB_GLYPHS: Record<string, Icon> = {
  home: House, treino: Barbell, pesquisa: Sparkle, notas: NotePencil,
  dash: SquaresFour, clips: FilmSlate, chat: ChatCircle, ux: UsersThree, perfil: UserCircle,
  kit: Toolbox, music: MusicNotes, term: TerminalWindow, files: FolderSimple, studio: Shapes, osint: Graph,
  casa: House, social: ChatsCircle, void: Planet,
};

export function TabGlyph({ id, active, size = 26 }: { id: string; active: boolean; size?: number }) {
  const I = TAB_GLYPHS[id] ?? SquaresFour;
  return <I size={size} weight={active ? 'fill' : 'regular'} aria-hidden style={{ display: 'block', flex: 'none' }} />;
}
