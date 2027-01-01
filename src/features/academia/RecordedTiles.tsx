import { useId } from 'react';
import { Link } from 'react-router';

import { ButtonLink } from '../../components/ButtonLink';
import { ErrorMessage } from '../../components/QueryStates';
import { Tile, TileEmptyState, TilePlaceholder, TileTitle } from '../../components/Tile';
import { academiaPaths } from './academiaPaths';
import { AcademiaIcon } from './academiaIcons';
import { useLiveSummary, useTracksSummary } from './api/academyQueries';
import {
  type ContinueLesson,
  type SummaryTrack,
  currentTrack,
  trackLessons,
} from './api/tracksSummaryContract';
import { Kicker, SideBadge, TileProgress } from './tileParts';

interface TileProps {
  readonly className: string;
}

/**
 * «Cursos», the head of the recorded side (canvas «Telas da Academia OG», 1a to 1c): the
 * play badge, «GRAVADO · FICA SALVO», what recorded means, the lessons done of the reader's
 * track, and «Enviar aula» for whoever may teach.
 */
export function CoursesHeadTile({ className }: TileProps) {
  const titleId = useId();
  const summary = useTracksSummary();
  const track = summary.data === undefined ? null : currentTrack(summary.data);
  const lessons = track === null ? null : trackLessons(track);
  // `canSchedule` is `create-content` on `academia`, which «Enviar aula» asks too.
  const canTeach = useLiveSummary().data?.canSchedule === true;

  return (
    <Tile tone="green" labelledBy={titleId} className={className}>
      <div className="flex items-center gap-3.5">
        <SideBadge icon="play-circle" className="bg-plant-black/35 text-off-white" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Kicker>Gravado · fica salvo</Kicker>
          <h2 id={titleId} className="text-2xl leading-tight font-bold">
            Cursos
          </h2>
          <p className="text-sm max-md:hidden">Assista quando quiser e retome de onde parou.</p>
        </div>
        {lessons !== null && (
          <p className="flex flex-none flex-col items-end gap-0.5 text-right">
            <span className="font-bold md:text-xl">
              {lessons.done} de {lessons.total}
              <span className="md:hidden"> aulas</span>
            </span>
            <span className="text-xs max-md:hidden">aulas da sua trilha</span>
          </p>
        )}
        {canTeach && (
          // «Enviar aula» works from `md` up in v1, so a phone does not offer it.
          <ButtonLink to={academiaPaths.enviar} variant="secondary" className="flex-none gap-2 max-md:hidden">
            <AcademiaIcon name="plus" size={18} />
            Enviar aula
          </ButtonLink>
        )}
      </div>
    </Tile>
  );
}

const minutes = (seconds: number) => Math.round(seconds / 60);

/** «Continuar de onde parou»: the lesson to pick up, its progress and the video's frame. */
export function ContinueTile({ className }: TileProps) {
  const titleId = useId();
  const summary = useTracksSummary();

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <h2 id={titleId} className="text-sm font-semibold">
        Continuar de onde parou
      </h2>
      {summary.isPending ? (
        <>
          <p role="status" className="sr-only">
            Carregando a sua aula…
          </p>
          <TilePlaceholder className="h-8 w-2/3" />
          <TilePlaceholder className="h-5 w-1/2" />
          <TilePlaceholder className="mt-auto h-11.5 w-44" />
        </>
      ) : summary.isError ? (
        <ErrorMessage
          onRetry={() => {
            void summary.refetch();
          }}
        >
          Não foi possível carregar os cursos.
        </ErrorMessage>
      ) : summary.data.continueLesson === null ? (
        <TileEmptyState
          icon={<AcademiaIcon name="play-circle" />}
          title="Nenhuma aula começada."
          hint="Escolha uma trilha abaixo e comece pela primeira aula."
        />
      ) : (
        <ContinueBody lesson={summary.data.continueLesson} />
      )}
    </Tile>
  );
}

function ContinueBody({ lesson }: { readonly lesson: ContinueLesson }) {
  const left = minutes(lesson.durationSeconds - lesson.positionSeconds);
  const percent = Math.round((lesson.positionSeconds / lesson.durationSeconds) * 100);
  const name = `${lesson.lessonNumber} ${lesson.lessonTitle}`;
  const details = [lesson.courseTitle, lesson.moduleTitle, lesson.teacher === null ? null : `com @${lesson.teacher.nickname}`]
    .filter((part) => part !== null)
    .join(' · ');

  return (
    <div className="flex min-h-0 flex-1 gap-5">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-2xl leading-tight font-bold wrap-break-word">{name}</p>
        <p className="text-sm text-off-white/90">{details}</p>
        <div className="mt-1 flex items-center gap-2.5">
          <TileProgress label={`Progresso de ${name}`} percent={percent} />
          <span className="flex-none text-sm font-semibold">
            {minutes(lesson.positionSeconds)} de {minutes(lesson.durationSeconds)} min
          </span>
        </div>
        <ButtonLink to={academiaPaths.lesson(lesson.lessonId)} className="mt-auto gap-2 self-start max-md:w-full">
          <AcademiaIcon name="play" size={18} />
          Continuar aula
        </ButtonLink>
      </div>
      {/* The video's frame repeats the link above, so it is left out of the Tab order and the tree. */}
      <Link
        to={academiaPaths.lesson(lesson.lessonId)}
        tabIndex={-1}
        aria-hidden="true"
        className="relative hidden aspect-video w-72 flex-none items-center justify-center self-center rounded-[1.375rem] bg-plant-black md:flex short:w-60"
      >
        <span className="flex size-14 items-center justify-center rounded-full bg-off-white/90 text-plant-black">
          <AcademiaIcon name="play" size={24} filled />
        </span>
        <span className="absolute right-2.5 bottom-2.5 rounded-full bg-plant-black/75 px-2.5 py-0.5 text-xs text-off-white">
          faltam {left} min
        </span>
      </Link>
    </div>
  );
}

/** «Trilhas»: the first three tracks, the reader's level and XP, and what each still needs. */
export function TracksTile({ className }: TileProps) {
  const titleId = useId();
  const summary = useTracksSummary();
  const current = summary.data === undefined ? null : currentTrack(summary.data);

  return (
    <Tile tone="dark" labelledBy={titleId} className={className}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <TileTitle id={titleId}>Trilhas</TileTitle>
        {summary.data !== undefined && (
          <p className="text-sm text-off-white/90">
            Seu nível: {summary.data.level.name} · {summary.data.level.xp} XP
          </p>
        )}
      </div>
      {summary.isPending ? (
        <>
          <p role="status" className="sr-only">
            Carregando as trilhas…
          </p>
          {[0, 1, 2].map((row) => (
            <TilePlaceholder key={row} className="h-16" />
          ))}
        </>
      ) : summary.isError ? (
        <ErrorMessage>Não foi possível carregar as trilhas.</ErrorMessage>
      ) : summary.data.tracks.length === 0 ? (
        <TileEmptyState
          icon={<AcademiaIcon name="play-circle" />}
          title="Nenhuma trilha publicada."
          hint="Os cursos aparecem aqui quando forem publicados."
        />
      ) : (
        <ul className="flex flex-col gap-2.5">
          {summary.data.tracks.slice(0, 3).map((track) => (
            <li key={track.id}>
              <TrackRow track={track} current={track.id === current?.id} />
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}

const rowClasses = 'flex min-h-14 items-center gap-3.5 rounded-[1.375rem] px-4 py-2.5';

function TrackRow({ track, current }: { readonly track: SummaryTrack; readonly current: boolean }) {
  const lessons = trackLessons(track);
  const sub =
    track.levelName === null
      ? `${String(track.courses.length)} cursos para qualquer nível`
      : `${String(track.courses.length)} cursos · ${String(lessons.total)} aulas`;
  const head = (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="flex flex-wrap items-center gap-2">
        {track.locked && <AcademiaIcon name="lock" size={18} />}
        <span className="rounded-full bg-plant-black/40 px-2.5 py-0.5 text-xs font-semibold">{track.levelName ?? 'Livre'}</span>
        <span className="font-semibold wrap-break-word">{track.title}</span>
        {current && <span className="sr-only">, sua trilha atual</span>}
      </span>
      <span className="text-sm text-off-white/90">{sub}</span>
    </span>
  );

  if (track.locked) {
    return (
      <div className={`${rowClasses} bg-plant-black/30 text-off-white/85`}>
        {head}
        <span className="flex-none text-right text-sm font-semibold">
          Faltam {track.xpMissing} XP<span className="sr-only"> para abrir</span>
        </span>
      </div>
    );
  }

  const next = track.courses.find((course) => course.completedLessons < course.lessons) ?? track.courses[0];
  const progress = (
    <span className="flex w-36 flex-none flex-col items-end gap-1.5">
      <span className="text-sm font-semibold">
        {lessons.done} de {lessons.total} aulas
      </span>
      <TileProgress
        label={`Progresso de ${track.title}`}
        percent={lessons.total === 0 ? 0 : Math.round((lessons.done / lessons.total) * 100)}
      />
    </span>
  );
  const fill = current ? 'bg-off-white/14' : 'bg-plant-black/30';

  if (next === undefined) {
    return (
      <div className={`${rowClasses} ${fill}`}>
        {head}
        {progress}
      </div>
    );
  }
  return (
    <Link to={academiaPaths.course(next.id)} className={`${rowClasses} ${fill} hover:bg-off-white/20`}>
      {head}
      {progress}
    </Link>
  );
}
