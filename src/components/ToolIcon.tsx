/**
 * iOS Settings-style icon tiles for the Void tools, plus file-type glyphs.
 * Glyphs: Phosphor Icons (MIT, phosphoricons.com). Apple's SF Symbols may not be used outside Apple platforms;
 * Phosphor's fill/bold weights are the closest licensed match. Brand marks come from BrandIcon (Simple Icons, CC0).
 * Every icon is imported from its own module so only the used ones reach the bundle.
 */
import { useId } from 'react';
import type { Icon } from '@phosphor-icons/react/dist/lib/types';
import { AndroidLogo } from '@phosphor-icons/react/AndroidLogo';
import { ArrowSquareOut } from '@phosphor-icons/react/ArrowSquareOut';
import { ArrowsCounterClockwise } from '@phosphor-icons/react/ArrowsCounterClockwise';
import { Asterisk } from '@phosphor-icons/react/Asterisk';
import { Binary } from '@phosphor-icons/react/Binary';
import { BracketsCurly } from '@phosphor-icons/react/BracketsCurly';
import { Buildings } from '@phosphor-icons/react/Buildings';
import { Certificate } from '@phosphor-icons/react/Certificate';
import { Clock } from '@phosphor-icons/react/Clock';
import { Code } from '@phosphor-icons/react/Code';
import { Copy } from '@phosphor-icons/react/Copy';
import { Cpu } from '@phosphor-icons/react/Cpu';
import { CurrencyCircleDollar } from '@phosphor-icons/react/CurrencyCircleDollar';
import { Database } from '@phosphor-icons/react/Database';
import { Detective } from '@phosphor-icons/react/Detective';
import { DownloadSimple } from '@phosphor-icons/react/DownloadSimple';
import { File } from '@phosphor-icons/react/File';
import { FileAudio } from '@phosphor-icons/react/FileAudio';
import { FileCode } from '@phosphor-icons/react/FileCode';
import { FileCss } from '@phosphor-icons/react/FileCss';
import { FileCsv } from '@phosphor-icons/react/FileCsv';
import { FileDoc } from '@phosphor-icons/react/FileDoc';
import { FileHtml } from '@phosphor-icons/react/FileHtml';
import { FileImage } from '@phosphor-icons/react/FileImage';
import { FileJs } from '@phosphor-icons/react/FileJs';
import { FileMd } from '@phosphor-icons/react/FileMd';
import { FilePdf } from '@phosphor-icons/react/FilePdf';
import { FilePy } from '@phosphor-icons/react/FilePy';
import { FileSvg } from '@phosphor-icons/react/FileSvg';
import { FileText } from '@phosphor-icons/react/FileText';
import { FileTs } from '@phosphor-icons/react/FileTs';
import { FileVideo } from '@phosphor-icons/react/FileVideo';
import { FileXls } from '@phosphor-icons/react/FileXls';
import { FileZip } from '@phosphor-icons/react/FileZip';
import { Fingerprint } from '@phosphor-icons/react/Fingerprint';
import { Folder } from '@phosphor-icons/react/Folder';
import { Gauge } from '@phosphor-icons/react/Gauge';
import { Globe } from '@phosphor-icons/react/Globe';
import { GlobeHemisphereWest } from '@phosphor-icons/react/GlobeHemisphereWest';
import { Graph } from '@phosphor-icons/react/Graph';
import { Hash } from '@phosphor-icons/react/Hash';
import { IdentificationCard } from '@phosphor-icons/react/IdentificationCard';
import { Key } from '@phosphor-icons/react/Key';
import { LinkSimple } from '@phosphor-icons/react/LinkSimple';
import { ListBullets } from '@phosphor-icons/react/ListBullets';
import { ListNumbers } from '@phosphor-icons/react/ListNumbers';
import { MagnifyingGlass } from '@phosphor-icons/react/MagnifyingGlass';
import { MapPinLine } from '@phosphor-icons/react/MapPinLine';
import { MapTrifold } from '@phosphor-icons/react/MapTrifold';
import { Palette } from '@phosphor-icons/react/Palette';
import { Password } from '@phosphor-icons/react/Password';
import { Percent } from '@phosphor-icons/react/Percent';
import { Robot } from '@phosphor-icons/react/Robot';
import { Shield } from '@phosphor-icons/react/Shield';
import { ShieldCheck } from '@phosphor-icons/react/ShieldCheck';
import { ShieldWarning } from '@phosphor-icons/react/ShieldWarning';
import { TextAa } from '@phosphor-icons/react/TextAa';
import { TextT } from '@phosphor-icons/react/TextT';
import { TreeStructure } from '@phosphor-icons/react/TreeStructure';
import { Wrench } from '@phosphor-icons/react/Wrench';
import { BrandIcon, BRAND, type Brand } from './BrandIcon';
import './icons.css';

/** one glyph per tool: what the tool does, not what category it is in */
const TOOL_GLYPH: Record<string, Icon> = {
  // Rede
  myip: GlobeHemisphereWest, ip: MapPinLine, dns: TreeStructure, rdns: ArrowsCounterClockwise, whois: IdentificationCard,
  subs: Graph, latency: Gauge, mac: Cpu,
  // Web
  headers: ListBullets, meta: MagnifyingGlass, links: LinkSimple, robots: Robot, source: Code, clone: Copy,
  download: DownloadSimple, unshort: ArrowSquareOut,
  // Segurança
  sechead: ShieldCheck, ssl: Certificate, pwned: ShieldWarning, hash: Hash, jwt: Key, pass: Password,
  // Dados
  json: BracketsCurly, b64: Binary, urlenc: Percent, time: Clock, uuid: Fingerprint, color: Palette,
  // Texto
  count: ListNumbers, regex: Asterisk, case: TextAa,
  // Utilidades
  cep: MapTrifold, cnpj: Buildings, fx: CurrencyCircleDollar,
};

/** tools that are about one service get that service's mark on its brand color, like third-party rows in iOS Settings */
const TOOL_BRAND: Record<string, Brand> = {
  gh: 'gh', github: 'gh', cf: 'cf', cloudflare: 'cf', gdns: 'google', google: 'google', le: 'le', letsencrypt: 'le',
  hibp: 'hibp', tg: 'tg', telegram: 'tg', wa: 'wa', whatsapp: 'wa', discord: 'discord', reddit: 'rd', yt: 'yt', youtube: 'yt',
};
/** brand tiles whose color is too light for a white glyph get a dark mark instead */
const BRAND_BG: Partial<Record<Brand, string>> = {
  gh: 'linear-gradient(180deg, #3a3f45, #16191d)', hibp: 'linear-gradient(180deg, #2f3440, #0e1015)', le: 'linear-gradient(180deg, #1c5a9c, #003a70)',
  google: 'linear-gradient(180deg, #ffffff, #f1f1f3)',
};

/** glyphs whose "fill" weight is a boxed cut-out (box inside the tile): these read better as bold strokes, like SF Symbols */
const BOLD = new Set<Icon>([Hash, Password, BracketsCurly, Binary, Percent, ListNumbers, ListBullets, Asterisk, TextAa, TextT, Code, LinkSimple, ArrowsCounterClockwise, ArrowSquareOut, Copy]);

const CAT_GLYPH: Record<string, Icon> = { Rede: Globe, Web: Code, Segurança: Shield, Dados: Database, Texto: TextT, Utilidades: Wrench, OSINT: Detective };
const slug = (cat: string) => cat.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function Tile({ cat, size, glyph: G, brand }: { cat: string; size: number; glyph?: Icon; brand?: Brand }) {
  if (brand) {
    const bg = BRAND_BG[brand] ?? `linear-gradient(180deg, color-mix(in srgb, ${BRAND[brand].hex} 82%, #fff), ${BRAND[brand].hex})`;
    return (
      <span className="ti t-brand" style={{ width: size, height: size, ['--ti-brand' as string]: bg }} aria-hidden>
        <span style={{ color: brand === 'google' ? undefined : '#fff', display: 'grid' }}><BrandIcon id={brand} size={Math.round(size * 0.6)} tint={brand === 'google'} /></span>
      </span>
    );
  }
  const I = G ?? CAT_GLYPH[cat] ?? Wrench;
  return <span className={'ti t-' + slug(cat)} style={{ width: size, height: size }} aria-hidden><I size={Math.round(size * (BOLD.has(I) ? 0.6 : 0.64))} weight={BOLD.has(I) ? 'bold' : 'fill'} color="#fff" /></span>;
}

/** tile for one tool: its own glyph (or brand mark) on the category color */
export function ToolIcon({ id, cat, size = 30 }: { id: string; cat: string; size?: number }) {
  return <Tile cat={cat} size={size} glyph={TOOL_GLYPH[id]} brand={TOOL_BRAND[id]} />;
}
/** tile for a whole category (section headers, filters) */
export function CategoryIcon({ cat, size = 30 }: { cat: string; size?: number }) {
  return <Tile cat={cat} size={size} />;
}

/* ───────── files ───────── */
type FileKind = { I: Icon; c: string };
const FILE_KINDS: [RegExp, FileKind][] = [
  [/\.html?$/i, { I: FileHtml, c: '#ff8a00' }],
  [/\.css$/i, { I: FileCss, c: '#2f80ed' }],
  [/\.(m?js|cjs|jsx)$/i, { I: FileJs, c: '#e2b100' }],
  [/\.tsx?$/i, { I: FileTs, c: '#3178c6' }],
  [/\.py$/i, { I: FilePy, c: '#3b77a8' }],
  [/\.md$/i, { I: FileMd, c: '#5e5ce6' }],
  [/\.svg$/i, { I: FileSvg, c: '#ff9f0a' }],
  [/\.(png|jpe?g|gif|webp|avif|bmp|heic)$/i, { I: FileImage, c: '#30b94d' }],
  [/\.(json|xml|ya?ml|sh|toml|ini|sql|c|cpp|rs|go|java|kt)$/i, { I: FileCode, c: '#9b59d0' }],
  [/\.csv$/i, { I: FileCsv, c: '#1f9d55' }],
  [/\.xlsx?$/i, { I: FileXls, c: '#1f9d55' }],
  [/\.docx?$/i, { I: FileDoc, c: '#2b6fd6' }],
  [/\.pdf$/i, { I: FilePdf, c: '#ff3b30' }],
  [/\.(zip|tar|gz|tgz|7z|rar|xz|bz2)$/i, { I: FileZip, c: '#a2845e' }],
  [/\.(mp3|wav|ogg|oga|m4a|flac|aac|opus)$/i, { I: FileAudio, c: '#ff2d55' }],
  [/\.(mp4|webm|mov|mkv|m4v|avi)$/i, { I: FileVideo, c: '#af52de' }],
  [/\.apk$/i, { I: AndroidLogo, c: '#3ddc84' }],
  [/\.(txt|log)$/i, { I: FileText, c: '#8e8e93' }],
];
const PLAIN: FileKind = { I: File, c: '#8e8e93' };

/** iOS Files-like glyph: blue filled folder, colored document per type */
export function FileIcon({ name, dir = false, size = 28 }: { name: string; dir?: boolean; size?: number }) {
  const gid = 'fi' + useId().replace(/[^\w-]/g, '');
  if (dir) {
    return (
      <Folder className="fi" size={size} weight="fill" color={`url(#${gid})`} aria-hidden>
        <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6cc4ff" /><stop offset="1" stopColor="#1a8cff" /></linearGradient></defs>
      </Folder>
    );
  }
  const { I, c } = FILE_KINDS.find(([re]) => re.test(name))?.[1] ?? PLAIN;
  return <I className="fi" size={size} weight="duotone" color={c} aria-hidden />;
}
