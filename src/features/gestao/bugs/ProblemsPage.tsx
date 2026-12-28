import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, type SubmitEvent, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';

import { Button } from '../../../components/Button';
import { RequestAlert } from '../../../components/ConfirmDialog';
import { Tile } from '../../../components/Tile';
import { ToastProvider } from '../../../components/Toast';
import { useToast } from '../../../components/toastContext';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { BodyState, DiaryHeader } from '../../diarios/diaryParts';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { noStaffAccessMessage } from '../api/adminErrors';
import { GestaoHeader } from '../GestaoHeader';
import { bugReportPath, gestaoPaths, problemPath } from '../gestaoPaths';
import { formatBugInstant, reportHeadline, reportsLabel } from './bugFormat';
import { BugsTabs } from './BugsTabs';
import { bugKeys, bugsApi, useProblem, useProblems } from './bugsApi';
import { type Problem, type ProblemDetail, type ProblemGroup, isBugRefusal, layerLabels, problemGroup, statusLabels } from './bugsContract';
import { ProblemAllFields } from './problemForm';
import { type ProblemFieldErrors, bugWriteMessage, bugWriteMessages, readProblemForm } from './problemRules';
import { NewProblemDialog } from './triageDialogs';
import { reportOnlyNote } from './BugReportDetail';

const wideQuery = '(min-width: 48rem)';

const groupLabels: Readonly<Record<ProblemGroup, string>> = { open: 'Abertos', fixed: 'Corrigidos', 'wont-fix': 'Não vamos corrigir' };
const groups: readonly ProblemGroup[] = ['open', 'fixed', 'wont-fix'];
const groupParams: Readonly<Record<ProblemGroup, string | null>> = { open: null, fixed: 'corrigidos', 'wont-fix': 'nao-vamos-corrigir' };

function readGroup(value: string | null): ProblemGroup {
  return value === 'corrigidos' ? 'fixed' : value === 'nao-vamos-corrigir' ? 'wont-fix' : 'open';
}

function groupHref(group: ProblemGroup): string {
  const param = groupParams[group];
  return param === null ? gestaoPaths.problems : `${gestaoPaths.problems}?grupo=${param}`;
}

/**
 * «Gestão» › «Bugs» › «Problemas»: the causes the reports were linked to, the most recently
 * changed first, in three groups («Abertos», «Corrigidos», «Não vamos corrigir»). A problem opens
 * beside the list from `md`, as its own screen below, with its fields to edit (the root cause and
 * where else the pattern shows among them) and its reports. A problem holds no personal data.
 */
export function ProblemsPage() {
  return (
    <ToastProvider>
      <Problems />
    </ToastProvider>
  );
}

function Problems() {
  const { problemId } = useParams();
  const [params] = useSearchParams();
  const group = readGroup(params.get('grupo'));
  // A problem's address keeps the group, so the list beside it stays the same.
  const { search } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const wide = useMediaQuery(wideQuery, true);
  const problems = useProblems();
  const [creating, setCreating] = useState(false);
  const newRef = useRef<HTMLButtonElement>(null);
  const shown = (problems.data ?? []).filter((problem) => problemGroup(problem.status) === group);
  const first = shown[0];

  useEffect(() => {
    if (wide && problemId === undefined && first !== undefined) {
      void navigate(`${problemPath(first.id)}${search}`, { replace: true });
    }
  }, [wide, problemId, first, search, navigate]);

  const showList = wide || problemId === undefined;
  const showDetail = wide || problemId !== undefined;

  return (
    <>
      <title>Problemas · Bugs · Gestão · OGLAB</title>
      <GestaoHeader
        title="Bugs"
        subtitle="O relato é o sintoma. O problema junta os relatos da mesma causa e guarda a causa de raiz e onde mais o mesmo padrão aparece."
        focusPath={wide ? gestaoPaths.problems : (problemId ?? gestaoPaths.problems)}
      />
      <BugsTabs />
      <div className="mt-4 flex flex-col gap-2.5 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)] short:mt-2">
        {showList && (
          <ProblemList
            problems={problems}
            shown={shown}
            group={group}
            search={search}
            selectedId={wide ? problemId : undefined}
            newRef={newRef}
            onCreate={() => {
              setCreating(true);
            }}
            className="md:col-span-5 md:min-h-0"
          />
        )}
        {showDetail && (
          <ProblemEditor
            problemId={problemId}
            listLoading={problems.isPending}
            standalone={!wide}
            onSaved={(problem) => {
              void queryClient.invalidateQueries({ queryKey: bugKeys.all });
              showToast(`${problem.reference} salvo.`);
            }}
            className="md:col-span-7 md:min-h-0"
          />
        )}
      </div>
      {creating && (
        <NewProblemDialog
          onCancel={() => {
            setCreating(false);
          }}
          onCreated={(problem) => {
            setCreating(false);
            void queryClient.invalidateQueries({ queryKey: bugKeys.all });
            showToast(`${problem.reference} criado.`);
            void navigate(problemPath(problem.id));
          }}
        />
      )}
    </>
  );
}

interface ProblemListProps {
  readonly problems: ReturnType<typeof useProblems>;
  readonly shown: readonly Problem[];
  readonly group: ProblemGroup;
  /** The address' query, which a problem's link keeps. */
  readonly search: string;
  readonly selectedId: string | undefined;
  readonly newRef: RefObject<HTMLButtonElement | null>;
  readonly onCreate: () => void;
  readonly className?: string;
}

function ProblemList({ problems, shown, group, search, selectedId, newRef, onCreate, className = '' }: ProblemListProps) {
  const titleId = useId();
  const all = problems.data ?? [];

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        <h2 id={titleId} className="flex-1 text-card-title font-bold">
          Problemas
        </h2>
        <Button ref={newRef} variant="secondary" onClick={onCreate}>
          Novo problema
        </Button>
      </div>
      <nav aria-label="Situação dos problemas">
        <ul className="flex flex-wrap gap-1.5">
          {groups.map((option) => (
            <li key={option}>
              <Link
                to={groupHref(option)}
                aria-current={option === group ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full border border-transparent px-3.5 text-sm font-semibold ${option === group ? 'bg-off-white text-plant-black forced-colors:border-[Highlight]' : 'bg-plant-black/28 hover:bg-plant-black/44'}`}
              >
                {groupLabels[option]}
                {problems.data !== undefined && <span>{all.filter((problem) => problemGroup(problem.status) === option).length}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex min-h-80 flex-col md:min-h-0 md:flex-1 md:scroll-inside">
        {problems.isPending ? (
          <BodyState role="status" icon={<DiaryIcon name="flag" />} title="Carregando problemas…" />
        ) : problems.isError ? (
          isBugRefusal(problems.error, 'forbidden') ? (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title={noStaffAccessMessage} />
          ) : (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Não foi possível carregar os problemas." hint="Tente de novo em alguns segundos.">
              <Button
                variant="secondary"
                onClick={() => {
                  void problems.refetch();
                }}
              >
                Tentar novamente
              </Button>
            </BodyState>
          )
        ) : shown.length === 0 ? (
          <BodyState role="status" icon={<DiaryIcon name="flag" />} title={`Nenhum problema em «${groupLabels[group]}».`} hint="Crie um problema a partir de um relato, ou com «Novo problema»." />
        ) : (
          <ul aria-label={`Problemas: ${groupLabels[group]}`} className="flex flex-col gap-2 md:pr-1">
            {shown.map((problem) => (
              <li key={problem.id}>
                <Link
                  to={`${problemPath(problem.id)}${search}`}
                  aria-current={problem.id === selectedId ? 'page' : undefined}
                  className={`flex min-h-18 flex-col gap-1 rounded-[1.375rem] border border-transparent py-3 pr-3 pl-4 -outline-offset-2 ${problem.id === selectedId ? 'bg-off-white/14 forced-colors:border-2 forced-colors:border-[Highlight]' : 'bg-plant-black/28 hover:bg-plant-black/44'}`}
                >
                  <span className="text-sm font-semibold">
                    {[problem.reference, layerLabels[problem.layer], ...(problem.area === '' ? [] : [problem.area])].join(' · ')}
                  </span>
                  <span className="line-clamp-2 wrap-anywhere">{problem.title}</span>
                  <span className="text-sm">
                    {statusLabels[problem.status]} · {reportsLabel(problem.reportCount)}
                    {problem.blockedCount > 0 && ` · ${String(problem.blockedCount)} travaram`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Tile>
  );
}

interface ProblemEditorProps {
  readonly problemId: string | undefined;
  readonly listLoading: boolean;
  readonly standalone: boolean;
  readonly onSaved: (problem: Problem) => void;
  readonly className?: string;
}

function ProblemEditor({ problemId, listLoading, standalone, onSaved, className = '' }: ProblemEditorProps) {
  const titleId = useId();
  const detail = useProblem(problemId);
  const back = standalone ? { to: gestaoPaths.problems, label: 'Problemas' } : undefined;

  return (
    <Tile tone="dark" labelledBy={titleId} className={`overflow-hidden ${className}`}>
      {detail.data !== undefined ? (
        <LoadedProblem key={`${detail.data.problem.id} ${detail.data.problem.updatedAt}`} detail={detail.data} titleId={titleId} back={back} onSaved={onSaved} />
      ) : (
        <>
          <DiaryHeader titleId={titleId} title="Problema" back={back} />
          {problemId === undefined && !listLoading ? (
            <BodyState icon={<DiaryIcon name="flag" />} title="Nenhum problema aberto." hint="Escolha um problema na lista." />
          ) : detail.isError ? (
            isBugRefusal(detail.error, 'notFound') ? (
              <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Este problema não existe." />
            ) : (
              <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Não foi possível abrir o problema." hint="Tente de novo em alguns segundos.">
                <Button
                  variant="secondary"
                  onClick={() => {
                    void detail.refetch();
                  }}
                >
                  Tentar novamente
                </Button>
              </BodyState>
            )
          ) : (
            <BodyState role="status" icon={<DiaryIcon name="flag" />} title="Carregando problema…" />
          )}
        </>
      )}
    </Tile>
  );
}

interface LoadedProblemProps {
  readonly detail: ProblemDetail;
  readonly titleId: string;
  readonly back: { readonly to: string; readonly label: string } | undefined;
  readonly onSaved: (problem: Problem) => void;
}

function LoadedProblem({ detail: { problem, reports }, titleId, back, onSaved }: LoadedProblemProps) {
  const titleRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<ProblemFieldErrors>({});
  const save = useMutation({
    mutationFn: (form: FormData) => bugsApi.saveProblem(problem.id, readProblemForm(form, problem).fields),
    onSuccess: onSaved,
  });

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending) {
      return;
    }
    const form = new FormData(event.currentTarget);
    const read = readProblemForm(form, problem);
    setErrors(read.errors);
    if (Object.keys(read.errors).length > 0) {
      titleRef.current?.focus();
      return;
    }
    save.mutate(form);
  };

  return (
    <>
      <DiaryHeader titleId={titleId} title={`${problem.reference} · ${problem.title}`} back={back} />
      <div className="flex flex-col gap-5 md:min-h-0 md:flex-1 md:scroll-inside md:pr-1">
        <p className="text-sm">
          {reportsLabel(problem.reportCount)}
          {problem.blockedCount > 0 && ` · ${String(problem.blockedCount)} travaram`}
          {problem.lastReportAt !== null && (
            <>
              {' · último em '}
              <time dateTime={problem.lastReportAt}>{formatBugInstant(problem.lastReportAt)}</time>
            </>
          )}
        </p>
        <form noValidate aria-label={`Editar ${problem.reference}`} onSubmit={submit} className="flex flex-col gap-4">
          <ProblemAllFields values={problem} errors={errors} titleRef={titleRef} />
          <RequestAlert error={save.isError ? bugWriteMessage(save.error) : undefined} errorMessages={bugWriteMessages} />
          <Button type="submit" className="self-start">
            {save.isPending ? 'Salvando…' : 'Salvar problema'}
          </Button>
        </form>
        <section aria-label="Relatos ligados" className="flex flex-col gap-2">
          <h3 className="font-bold">Relatos ligados</h3>
          {reports.length === 0 ? (
            <p className="text-sm">Nenhum relato ligado ainda.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {reports.map((report) => (
                <li key={report.id}>
                  <Link to={bugReportPath(report.id, 'linked')} className="flex flex-col gap-0.5 rounded-[1.375rem] bg-plant-black/28 px-4 py-2.5 hover:bg-plant-black/44">
                    <span className="text-sm font-semibold">{reportHeadline(report)}</span>
                    <span className="line-clamp-1 wrap-anywhere">{report.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <p className="text-sm text-green-gray">{reportOnlyNote}</p>
      </div>
    </>
  );
}
