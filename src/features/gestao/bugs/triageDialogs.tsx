import { useMutation } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';

import { FormDialog } from '../../../components/FormDialog';
import { fieldFillClasses } from '../../../components/fieldErrorClasses';
import { bugsApi, useProblems } from './bugsApi';
import type { OpenedReport, Problem } from './bugsContract';
import { ProblemNameFields } from './problemForm';
import { type ProblemFieldErrors, blankProblem, bugWriteMessage, bugWriteMessages, readProblemForm } from './problemRules';
import { FieldNeedMark } from '../../../components/FieldNeed';

interface LinkProblemDialogProps {
  readonly report: OpenedReport;
  readonly onLinked: (report: OpenedReport) => void;
  readonly onCancel: () => void;
}

/** «Ligar a outro problema»: any problem, the most recently changed first. */
export function LinkProblemDialog({ report, onLinked, onCancel }: LinkProblemDialogProps) {
  const problems = useProblems();
  const selectId = useId();
  const selectRef = useRef<HTMLSelectElement>(null);
  const link = useMutation({
    mutationFn: (problemId: string) => bugsApi.triage(report.id, { to: 'problem', problemId }),
    onSuccess: onLinked,
  });
  const options = problems.data ?? [];

  return (
    <FormDialog
      title={`Ligar ${report.reference} a um problema`}
      submitLabel="Ligar"
      pendingLabel="Ligando…"
      pending={link.isPending}
      error={link.isError ? bugWriteMessage(link.error) : problems.isError ? 'Não foi possível carregar os problemas.' : undefined}
      errorMessages={[...bugWriteMessages, 'Não foi possível carregar os problemas.']}
      initialFocusRef={selectRef}
      onCancel={onCancel}
      onSubmit={(form) => {
        const problemId = form.get('problemId');
        if (typeof problemId === 'string' && problemId !== '') {
          link.mutate(problemId);
        }
      }}
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-1.5">
          <label htmlFor={selectId} className="font-semibold">
            Problema
          </label>
          <FieldNeedMark need="required" />
        </div>
        <select
          ref={selectRef}
          id={selectId}
          name="problemId"
          defaultValue={report.problem?.id ?? report.suggestion?.id}
          disabled={problems.isPending}
          className={`min-h-11.5 w-full min-w-0 rounded-lg px-4 ${fieldFillClasses}`}
        >
          {problems.isPending && <option value="">Carregando problemas…</option>}
          {problems.isSuccess && options.length === 0 && <option value="">Nenhum problema ainda</option>}
          {options.map((problem) => (
            <option key={problem.id} value={problem.id}>
              {problem.reference} · {problem.title}
            </option>
          ))}
        </select>
      </div>
    </FormDialog>
  );
}

interface NewProblemDialogProps {
  /** The report the new problem starts from, linked to it once created; none from «Problemas». */
  readonly report?: OpenedReport | undefined;
  readonly onCreated: (problem: Problem, report: OpenedReport | undefined) => void;
  readonly onCancel: () => void;
}

/**
 * «Criar problema novo» (or «Novo problema» on «Problemas»): the title, the layer and the area;
 * the cause and the rest are written on «Problemas». From a report, the report is then linked to
 * it. A refusal of the link after the problem exists still counts as created.
 */
export function NewProblemDialog({ report, onCreated, onCancel }: NewProblemDialogProps) {
  const titleRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<ProblemFieldErrors>({});
  const create = useMutation({
    mutationFn: async (form: FormData) => {
      const problem = await bugsApi.createProblem(readProblemForm(form, blankProblem).fields);
      const linked = report === undefined ? undefined : await bugsApi.triage(report.id, { to: 'problem', problemId: problem.id }).catch(() => undefined);
      return { problem, linked };
    },
    onSuccess: ({ problem, linked }) => {
      onCreated(problem, linked);
    },
  });

  return (
    <FormDialog
      title={report === undefined ? 'Novo problema' : `Criar problema para ${report.reference}`}
      submitLabel="Criar problema"
      pendingLabel="Criando…"
      pending={create.isPending}
      error={create.isError ? bugWriteMessage(create.error) : undefined}
      errorMessages={bugWriteMessages}
      initialFocusRef={titleRef}
      size="md"
      onCancel={onCancel}
      onSubmit={(form) => {
        const read = readProblemForm(form, blankProblem);
        setErrors(read.errors);
        if (Object.keys(read.errors).length > 0) {
          titleRef.current?.focus();
          return;
        }
        create.mutate(form);
      }}
    >
      <ProblemNameFields values={blankProblem} errors={errors} titleRef={titleRef} />
    </FormDialog>
  );
}
