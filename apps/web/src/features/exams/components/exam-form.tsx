"use client";

import type { Database } from "@akademikzihin/shared-types";
import { useActionState } from "react";

import {
  Field,
  FormMessage,
  SelectInput,
  SubmitButton,
  TextInput,
} from "@/components/ui/form-controls";
import { INITIAL_ACTION_STATE } from "@/lib/action-state";
import { utcToLocalInput } from "@/lib/date-time";
import { EXAM_TYPE_LABELS } from "@/lib/labels";

import { createExamAction, updateExamAction } from "../actions";

type Exam = Database["public"]["Tables"]["exams"]["Row"];
type Course = Pick<Database["public"]["Tables"]["courses"]["Row"], "id" | "name" | "code">;

export function ExamForm({ courses, exam }: { readonly courses: Course[]; readonly exam?: Exam }) {
  const [state, action] = useActionState(
    exam ? updateExamAction : createExamAction,
    INITIAL_ACTION_STATE,
  );
  return (
    <form action={action} className="form-grid">
      {exam ? <input name="id" type="hidden" value={exam.id} /> : null}
      <Field error={state.fieldErrors.title?.[0]} label="Başlık" name="title" required>
        <TextInput defaultValue={exam?.title} name="title" required />
      </Field>
      <Field error={state.fieldErrors.course_id?.[0]} label="Ders" name="course_id" required>
        <SelectInput defaultValue={exam?.course_id ?? ""} name="course_id" required>
          <option disabled value="">
            Ders seçin
          </option>
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.code ? `${course.code} · ` : ""}
              {course.name}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field error={state.fieldErrors.exam_at?.[0]} label="Tarih ve saat" name="exam_at" required>
        <TextInput
          defaultValue={utcToLocalInput(exam?.exam_at ?? null)}
          name="exam_at"
          required
          type="datetime-local"
        />
      </Field>
      <Field error={state.fieldErrors.exam_type?.[0]} label="Sınav türü" name="exam_type">
        <SelectInput defaultValue={exam?.exam_type ?? "midterm"} name="exam_type">
          {Object.entries(EXAM_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field error={state.fieldErrors.location?.[0]} label="Konum" name="location">
        <TextInput defaultValue={exam?.location ?? ""} name="location" />
      </Field>
      <Field
        error={state.fieldErrors.weight_percent?.[0]}
        label="Not ağırlığı (%)"
        name="weight_percent"
      >
        <TextInput
          defaultValue={exam?.weight_percent ?? ""}
          max="100"
          min="0"
          name="weight_percent"
          step="0.5"
          type="number"
        />
      </Field>
      <Field error={state.fieldErrors.target_grade?.[0]} label="Hedef not" name="target_grade">
        <TextInput
          defaultValue={exam?.target_grade ?? ""}
          max="100"
          min="0"
          name="target_grade"
          step="0.5"
          type="number"
        />
      </Field>
      <Field
        error={state.fieldErrors.preparation_level?.[0]}
        label="Hazırlık düzeyi"
        name="preparation_level"
      >
        <SelectInput defaultValue={exam?.preparation_level ?? 0} name="preparation_level">
          {[0, 1, 2, 3, 4, 5].map((value) => (
            <option key={value} value={value}>
              {value} / 5
            </option>
          ))}
        </SelectInput>
      </Field>
      <div className="form-actions">
        <SubmitButton>{exam ? "Sınavı güncelle" : "Sınav ekle"}</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
