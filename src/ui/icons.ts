import {
  ChevronDown, ChevronLeft, ChevronRight, CircleHelp, CloudSun, createElement, Crosshair, Dices, Dna, Eraser, FlaskConical, GripVertical, Hand, Image, Link,
  Lightbulb, Magnet, Minus, Moon, MousePointer2, Paintbrush, PanelRight, Pause, Pencil, Play, Plus, RotateCcw, Save, Shuffle, StepForward, Sun, Trash2, Undo2,
  Volume2, VolumeX, Wheat, WheatOff, X, Check, BrickWall, ScanSearch, Sigma, Bug, FastForward, PenLine, Apple, Columns2, Video, GraduationCap, Captions, Target, Gamepad2, Puzzle, Map as MapIcon, Maximize, Feather, Flag, ChartSpline, Milestone, Hammer, Redo2, Camera, Search, ExternalLink, CodeXml, type IconNode,
} from 'lucide';

const ICONS = {
  chevron: ChevronDown, left: ChevronLeft, right: ChevronRight, help: CircleHelp, auto: CloudSun, crosshair: Crosshair, dice: Dices, dna: Dna, eraser: Eraser,
  flask: FlaskConical, grip: GripVertical, hand: Hand, gallery: Image, link: Link, hint: Lightbulb, attract: Magnet, minus: Minus, moon: Moon, pointer: MousePointer2,
  paint: Paintbrush, panel: PanelRight, pause: Pause, edit: Pencil, play: Play, plus: Plus, reset: RotateCcw, save: Save, shuffle: Shuffle, step: StepForward,
  sun: Sun, trash: Trash2, undo: Undo2, soundOn: Volume2, soundOff: VolumeX, boom: Wheat, famine: WheatOff, close: X, check: Check, wall: BrickWall, compare: ScanSearch,
  sigma: Sigma, microbe: Bug, skip: FastForward, pen: PenLine, food: Apple, split: Columns2, clip: Video, lesson: GraduationCap, captions: Captions, goal: Target, play_as: Gamepad2, puzzle: Puzzle, map: MapIcon, ambient: Maximize, nudge: Feather, race: Flag, chart: ChartSpline, journey: Milestone, hammer: Hammer, redo: Redo2, picture: Camera, find: Search, out: ExternalLink, embed: CodeXml,
} satisfies Record<string, IconNode>;
export type IconName = keyof typeof ICONS;

export function icon(name: IconName, size = 18): SVGElement {
  return createElement(ICONS[name], { width: size, height: size, 'stroke-width': 1.75, 'aria-hidden': 'true', class: 'icon' });
}
