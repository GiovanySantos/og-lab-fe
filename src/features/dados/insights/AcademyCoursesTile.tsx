import { type ReactNode, useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useAcademyCoursesInsights } from '../api/dataApi';
import type { StopQuarters } from '../api/insightsContract';
import { DataState } from '../DataState';
import { formatCount } from '../dataFormat';
import { formatNickname, formatPercent, stopQuarterLabels } from '../insightsFormat';
import { RankList } from './RankList';

interface AcademyCoursesTileProps {
  readonly academyCourses: ReturnType<typeof useAcademyCoursesInsights>;
  readonly className?: string;
}

/**
 * «Academia gravada» (data v1, `academyCourses`): the recorded courses in the period. Four cards:
 * «Cursos», each course's completion of those who started it; «Aulas», each lesson's viewers, the
 * share that completed it and where the others stopped, by quarter of the video; «Trilhas», with
 * their level; and «Professores», the lessons each published, by @apelido. Each list scrolls inside
 * its card. Counts only: nobody's progress is listed.
 */
export function AcademyCoursesTile({ academyCourses, className = '' }: AcademyCoursesTileProps) {
  const titleId = useId();

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <TileTitle id={titleId}>Academia gravada</TileTitle>
        <p className="text-sm">Gravado · fica salvo</p>
      </div>
      <DataState query={academyCourses} loading="Carregando os cursos gravados da Academia…">
        {(data) => (
          <div className="grid min-h-0 gap-2.5 lg:grid-cols-12">
            <Card title="Cursos" className="lg:col-span-4">
              {data.courses.length === 0 ? (
                <p className="text-sm">Nenhum curso publicado.</p>
              ) : (
                <RankList
                  label="Conclusão por curso"
                  max={100}
                  items={data.courses.map((course, index) => ({
                    key: `${String(index)} ${course.title}`,
                    label: course.title,
                    detail: course.track ?? 'Sem trilha',
                    value: course.completionRate ?? 0,
                    text: `${formatCount(course.completed)} de ${formatCount(course.started)} · ${
                      course.completionRate === null ? '—' : formatPercent(course.completionRate)
                    }`,
                  }))}
                />
              )}
            </Card>
            <Card title="Aulas" className="lg:col-span-5">
              {data.lessons.length === 0 ? (
                <p className="text-sm">Nenhuma aula gravada foi aberta no período.</p>
              ) : (
                <ol aria-label="Aulas mais vistas" className="flex flex-col gap-2.5">
                  {data.lessons.map((lesson, index) => (
                    <li key={`${String(index)} ${lesson.title}`} className="flex flex-col gap-1 text-sm">
                      <p className="flex flex-wrap items-baseline justify-between gap-x-2">
                        <span className="min-w-0 font-semibold break-words">{lesson.title}</span>
                        <span className="tabular-nums">
                          {lesson.viewers === 1 ? '1 pessoa' : `${formatCount(lesson.viewers)} pessoas`} ·{' '}
                          {formatPercent(lesson.completedPercent)} concluíram
                        </span>
                      </p>
                      <p className="text-xs">{lesson.course}</p>
                      <div aria-hidden="true" className="h-1.5 rounded-full bg-current/15">
                        <div
                          className="h-full rounded-full bg-current/80 forced-colors:bg-[CanvasText]"
                          style={{ width: `${String(lesson.completedPercent)}%` }}
                        />
                      </div>
                      <Stops title={lesson.title} stops={lesson.stops} />
                    </li>
                  ))}
                </ol>
              )}
            </Card>
            <div className="flex min-w-0 flex-col gap-2.5 lg:col-span-3">
              <Card title="Trilhas">
                {data.tracks.length === 0 ? (
                  <p className="text-sm">Nenhuma trilha publicada.</p>
                ) : (
                  <RankList
                    label="Pessoas por trilha"
                    items={data.tracks.map((track, index) => ({
                      key: `${String(index)} ${track.title}`,
                      label: track.title,
                      detail: `${track.level ?? 'Sem nível'} · ${formatCount(track.finished)} terminaram`,
                      value: track.started,
                      text: `${formatCount(track.started)} começaram`,
                    }))}
                  />
                )}
              </Card>
              <Card title="Professores">
                {data.teachers.length === 0 ? (
                  <p className="text-sm">Nenhuma aula publicada no período.</p>
                ) : (
                  <RankList
                    label="Aulas publicadas por professor"
                    items={data.teachers.map((teacher, index) => ({
                      key: `${String(index)} ${teacher.nickname ?? ''}`,
                      label: formatNickname(teacher.nickname),
                      value: teacher.lessons,
                      text: teacher.lessons === 1 ? '1 aula' : `${formatCount(teacher.lessons)} aulas`,
                    }))}
                  />
                )}
              </Card>
            </div>
          </div>
        )}
      </DataState>
    </Tile>
  );
}

function Card({ title, className = '', children }: { readonly title: string; readonly className?: string; readonly children: ReactNode }) {
  return (
    <div className={`flex min-w-0 flex-col gap-2.5 rounded-[1.375rem] bg-plant-black/25 px-4 py-2.5 ${className}`}>
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="max-h-80 min-h-0 scroll-inside">{children}</div>
    </div>
  );
}

/**
 * Where those who did not complete a lesson stopped, by quarter of the video: four small columns
 * against the largest, each with its count under it. One image named with the four counts.
 */
function Stops({ title, stops }: { readonly title: string; readonly stops: StopQuarters }) {
  const top = Math.max(...stops);
  const described = stops.map((stop, quarter) => `${formatCount(stop)} ${stopQuarterLabels[quarter] ?? ''}`).join(', ');

  return (
    <div role="img" aria-label={`Onde pararam em ${title}: ${described}`} className="flex items-end gap-2">
      <span className="text-xs">Onde pararam</span>
      <span className="flex items-end gap-1">
        {stops.map((stop, quarter) => (
          <span key={stopQuarterLabels[quarter]} className="flex w-7 flex-col items-center gap-0.5">
            <span className="flex h-6 w-full items-end rounded-sm bg-current/15">
              <span
                className="w-full rounded-sm bg-current/80 forced-colors:bg-[CanvasText]"
                style={{ height: stop === 0 ? '0' : `${String(Math.max(12, (stop / top) * 100))}%` }}
              />
            </span>
            <span className="text-xs tabular-nums">{formatCount(stop)}</span>
          </span>
        ))}
      </span>
    </div>
  );
}
