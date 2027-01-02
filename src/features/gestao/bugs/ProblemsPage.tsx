import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';

import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { RequestAlert } from '../../../components/ConfirmDialog';
import { PageHeader } from '../../../components/PageHeader';
import { TextAreaField } from '../../../components/TextAreaField';
import { TextField } from '../../../components/TextField';
import { Tile } from '../../../components/Tile';
import { ToastProvider } from '../../../components/Toast';
import { useToast } from '../../../components/toastContext';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { BodyState, DiaryHeader } from '../../diarios/diaryParts';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { noStaffAccessMessage } from '../api/adminErrors';
import { bugReportPath, gestaoPaths, problemPath } from '../gestaoPaths';
import { CountPills, FilterBar, ItemCard, StepsBox } from './bugParts';
import { distinctSorted, filterProblems, readProblemFilters, withParams } from './bugFilters';
import { formatBugInstant, reportsLabel, untriagedLabel } from './bugFormat';
import { bugKeys, bugsApi, useOpenedReport, useProblem, useProblems, useTriageList } from './bugsApi';
import {
  type Problem,
  type ProblemDetail,
  type ProblemGroup,
  blockedLabel,
  isBugRefusal,
  layerLabels,
  problemGroup,
  problemLayers,
  problemLimits,
  statusLabels,
} from './bugsContract';
import { LayerField, StatusField } from './problemForm';
import { type ProblemFieldErrors, areaMessages, bugWriteMessage, bugWriteMessages, pullRequestsMessages, readProblemForm, titleMessages } from './problemRules';
import { NewProblemDialog } from './triageDialogs';
import { reportOnlyNote } from './BugReportDetail';

const wideQuery = '(min-width: 48rem)';

const groupLabels: Readonly<Record<ProblemGroup, string>> = { open: 'Abertos', fixed: 'Corrigidos', 'wont-fix': 'Não vamos corrigir' };
const groups: readonly ProblemGroup[] = ['open', 'fixed', 'wont-fix'];
const groupParams: Readonly<Record<ProblemGroup, string | null>> = { open: null, fixed: 'corrigidos', 'wont-fix': 'nao-vamos-corrigir' };

function readGroup(value: string | null): ProblemGroup {
  return value === 'corrigidos' ? 'fixed' : value === 'nao-vamos-corrigir' ? 'wont-fix' : 'open';
}

/** «7 relatos · 3 travaram». */
function countsLine(problem: Problem): string {
  return `${reportsLabel(problem.reportCount)}${problem.blockedCount > 0 ? ` · ${String(problem.blockedCount)} travaram` : ''}`;
}

/**
 * «Gestão» › «Bugs» › «Problemas» (the canvas «Aba Bugs na Gestão»): the causes the reports were
 * linked to, the most recently changed first, in three groups («Abertos», «Corrigidos», «Não vamos
 * corrigir»), and under them the reports still waiting with «Triar o próximo». A problem opens
 * beside the list from `md`, as its own screen below: its root cause and where else the pattern
 * shows, its reports and the last steps of the newest, and on the right its title, layer, area,
 * status and pull requests with «Salvar problema». A problem holds no personal data.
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
  const filters = readProblemFilters(params);
  const all = problems.data ?? [];
  const shown = filterProblems(all, filters).filter((problem) => problemGroup(problem.status) === group);
  const setFilter = (changes: Readonly<Record<string, string | null>>) => {
    void navigate(`${gestaoPaths.problems}${withParams(search, changes)}`, { replace: true });
  };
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
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-6">
        <div className="min-w-0 md:flex-1">
          <PageHeader
            title="Problemas"
            subtitle="O relato é o sintoma. O problema junta os relatos da mesma causa e guarda a causa de raiz e onde mais o mesmo padrão aparece."
            back={{ to: gestaoPaths.bugs, label: 'Bugs' }}
            focusPath={wide ? gestaoPaths.problems : (problemId ?? gestaoPaths.problems)}
          />
        </div>
        <Button
          variant="secondary"
          className="self-start md:self-end"
          onClick={() => {
            setCreating(true);
          }}
        >
          Novo problema
        </Button>
      </div>
      {/* On a phone an open item is a screen of its own: the views and filters stay with the list. */}
      {showList && (
        <>
      <CountPills
        label="Situação dos problemas"
        options={groups.map((option) => ({
          key: option,
          label: groupLabels[option],
          to: `${gestaoPaths.problems}${withParams(search, { grupo: groupParams[option] })}`,
          count: problems.data === undefined ? undefined : all.filter((problem) => problemGroup(problem.status) === option).length,
          current: option === group,
        }))}
      >
        <FilterBar
          label="Filtros dos problemas"
          choices={[
            {
              name: 'camada',
              label: 'Camada',
              value: filters.layer ?? '',
              options: problemLayers.map((layer) => ({ value: layer, label: layerLabels[layer] })),
              onChange: (value) => {
                setFilter({ camada: value });
              },
            },
            {
              name: 'area',
              label: 'Área',
              value: filters.area ?? '',
              options: distinctSorted([...all.map((problem) => problem.area), ...(filters.area === null ? [] : [filters.area])]).map((area) => ({ value: area, label: area })),
              onChange: (value) => {
                setFilter({ area: value });
              },
            },
          ]}
        />
      </CountPills>
        </>
      )}
      <div className="mt-4 flex flex-col gap-2.5 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)] short:mt-2">
        {showList && (
          <ProblemList
            problems={problems}
            shown={shown}
            group={group}
            search={search}
            filtered={filters.layer !== null || filters.area !== null}
            selectedId={wide ? problemId : undefined}
            className="md:col-span-5 md:min-h-0 lg:col-span-4"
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
            className="md:col-span-7 md:min-h-0 lg:col-span-8"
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
  readonly filtered: boolean;
  readonly selectedId: string | undefined;
  readonly className?: string;
}

function ProblemList({ problems, shown, group, search, filtered, selectedId, className = '' }: ProblemListProps) {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className={`flex min-w-0 flex-col ${className}`}>
      <h2 id={titleId} className="sr-only">
        Problemas
      </h2>
      <div className="flex min-h-60 flex-col gap-2 md:min-h-0 md:flex-1 md:scroll-inside md:pr-1">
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
        ) : shown.length === 0 && filtered ? (
          <BodyState role="status" icon={<DiaryIcon name="flag" />} title="Nenhum problema com esses filtros." hint="Mude ou limpe os filtros acima." />
        ) : shown.length === 0 ? (
          <BodyState role="status" icon={<DiaryIcon name="flag" />} title={`Nenhum problema em «${groupLabels[group]}».`} hint="Crie um problema a partir de um relato, ou com «Novo problema»." />
        ) : (
          <ul aria-label={`Problemas: ${groupLabels[group]}`} className="flex flex-col gap-2">
            {shown.map((problem) => (
              <li key={problem.id}>
                <ItemCard
                  to={`${problemPath(problem.id)}${search}`}
                  selected={problem.id === selectedId}
                  meta={[problem.reference, layerLabels[problem.layer], ...(problem.area === '' ? [] : [problem.area])].join(' · ')}
                  aside={countsLine(problem)}
                  title={problem.title}
                  footer={[statusLabels[problem.status], ...(problem.pullRequests === '' ? [] : [problem.pullRequests])].join(' · ')}
                />
              </li>
            ))}
          </ul>
        )}
        <UntriagedCard />
      </div>
    </section>
  );
}

/** «N relatos sem problema»: the newest one waiting and «Triar o próximo», under the problems. */
function UntriagedCard() {
  const titleId = useId();
  const untriaged = useTriageList('untriaged');
  const next = untriaged.data?.reports[0];
  const count = untriaged.data?.counts.untriaged ?? 0;

  if (next === undefined) {
    return null;
  }
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2 rounded-[1.375rem] bg-tile-dark px-4 py-3">
      <h3 id={titleId} className="font-semibold">
        {untriagedLabel(count)}
      </h3>
      <p className="line-clamp-2 text-sm wrap-anywhere">
        {next.reference} · {next.page} · «{next.text}»
      </p>
      <ButtonLink to={bugReportPath(next.id, 'untriaged')} variant="primary" className="self-start">
        Triar o próximo
      </ButtonLink>
    </section>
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
  // The newest linked report's last steps, as the canvas shows them under the reports.
  const newest = useOpenedReport(reports[0]?.id);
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
      <form
        noValidate
        aria-label={`Editar ${problem.reference}`}
        onSubmit={submit}
        className="flex flex-col gap-5 md:min-h-0 md:flex-1 md:scroll-inside md:pr-1 lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-6"
      >
        <div className="flex min-w-0 flex-col gap-4">
          <p className="text-sm">
            {countsLine(problem)}
            {problem.lastReportAt !== null && (
              <>
                {' · último em '}
                <time dateTime={problem.lastReportAt}>{formatBugInstant(problem.lastReportAt)}</time>
              </>
            )}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextAreaField need="optional" label="Causa de raiz" name="rootCause" maxLength={problemLimits.rootCause} defaultValue={problem.rootCause} error={errors.rootCause} sizeClassName="min-h-32" />
            <TextAreaField need="optional"
              label="Onde mais esse padrão aparece"
              name="reach"
              maxLength={problemLimits.reach}
              defaultValue={problem.reach}
              error={errors.reach}
              sizeClassName="min-h-32"
            />
          </div>
          <section aria-label="Relatos ligados" className="flex flex-col gap-2">
            <h3 className="text-sm">Relatos ligados</h3>
            {reports.length === 0 ? (
              <p className="text-sm">Nenhum relato ligado ainda.</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {reports.map((report) => {
                  const blocked = blockedLabel(report.blocked);
                  return (
                    <li key={report.id}>
                      <Link
                        to={bugReportPath(report.id, 'linked')}
                        className="flex items-baseline gap-2 rounded-[1.375rem] bg-plant-black/28 px-4 py-2.5 text-sm hover:bg-plant-black/44"
                      >
                        <span className="min-w-0 flex-1 truncate">
                          <span className="font-semibold">{report.reference}</span> {report.nickname === null ? 'sem conta' : `@${report.nickname}`} · «{report.text}»
                        </span>
                        {blocked !== null && <span className={`flex-none ${report.blocked === true ? 'font-semibold text-og-gold' : ''}`}>{blocked}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          {newest.data !== undefined && <StepsBox title={`Últimos passos de ${newest.data.reference}`} steps={newest.data.context.steps} />}
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:border-l lg:border-off-white/14 lg:pl-6">
          <TextField need="required" ref={titleRef} label="Título" name="title" defaultValue={problem.title} autoComplete="off" error={errors.title} errorMessages={titleMessages} />
          <LayerField defaultValue={problem.layer} />
          <TextField need="optional" label="Área" name="area" defaultValue={problem.area} autoComplete="off" placeholder="Diários" error={errors.area} errorMessages={areaMessages} />
          <StatusField defaultValue={problem.status} />
          <TextField need="optional"
            label="PRs"
            name="pullRequests"
            defaultValue={problem.pullRequests}
            autoComplete="off"
            placeholder="og-lab-be PR 97"
            error={errors.pullRequests}
            errorMessages={pullRequestsMessages}
          />
          <p className="rounded-[1.375rem] bg-plant-black/28 px-4 py-3 text-sm">{reportOnlyNote}</p>
          <RequestAlert error={save.isError ? bugWriteMessage(save.error) : undefined} errorMessages={bugWriteMessages} />
          <Button type="submit" className="w-full justify-center">
            {save.isPending ? 'Salvando…' : 'Salvar problema'}
          </Button>
        </div>
      </form>
    </>
  );
}
