import { Link } from 'react-router';

import { lessonPagePath } from './academiaPaths';
import type { CoursePage } from './api/academyContract';
import { lessonStateText } from './courseText';
import { formatVideoTime } from './player/videoTime';

interface LessonListProps {
  readonly course: CoursePage;
  /** The lesson on screen, marked by its fill. */
  readonly currentId?: string | undefined;
}

/** A course's lessons in their order, each a link: number, title, state and length. */
export function LessonList({ course, currentId }: LessonListProps) {
  return (
    <ol aria-label="Aulas do curso" className="flex min-h-0 flex-col gap-2 md:flex-1 md:scroll-inside md:pr-1">
      {course.lessons.map((lesson, index) => (
        <li key={lesson.id}>
          <Link
            to={lessonPagePath(course.id, lesson.id)}
            aria-current={lesson.id === currentId ? 'page' : undefined}
            className={`flex min-h-16 items-center gap-3.5 rounded-pill border border-transparent px-4 py-2.5 ${
              lesson.id === currentId
                ? 'bg-off-white/14 forced-colors:outline-2'
                : 'bg-plant-black/28 hover:bg-plant-black/44 active:bg-plant-black/50'
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex size-9 flex-none items-center justify-center rounded-full border border-transparent text-item font-bold ${lesson.completed ? 'bg-success-green text-plant-black' : 'bg-plant-black/40'}`}
            >
              {lesson.completed ? <CheckIcon /> : index + 1}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-item font-semibold wrap-anywhere">
                <span className="sr-only">Aula {index + 1}: </span>
                {lesson.title}
              </span>
              <span className="text-sm">{lessonStateText(lesson)}</span>
            </span>
            <span className="flex-none text-sm tabular-nums">
              <span className="sr-only">Duração: </span>
              {formatVideoTime(lesson.durationSeconds)}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

export function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="flex-none"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
