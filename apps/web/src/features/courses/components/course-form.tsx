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
import { COLOR_OPTIONS } from "@/lib/labels";

import { createCourseAction, updateCourseAction } from "../actions";

type Course = Database["public"]["Tables"]["courses"]["Row"];

export function CourseForm({ course }: { readonly course?: Course }) {
  const [state, action] = useActionState(
    course ? updateCourseAction : createCourseAction,
    INITIAL_ACTION_STATE,
  );
  return (
    <form action={action} className="form-grid">
      {course ? <input name="id" type="hidden" value={course.id} /> : null}
      <Field error={state.fieldErrors?.name?.[0]} label="Ders adı" name="name" required>
        <TextInput defaultValue={course?.name} name="name" required />
      </Field>
      <Field error={state.fieldErrors?.code?.[0]} label="Ders kodu" name="code">
        <TextInput defaultValue={course?.code ?? ""} name="code" placeholder="BIL101" />
      </Field>
      <Field error={state.fieldErrors?.instructor?.[0]} label="Öğretim elemanı" name="instructor">
        <TextInput defaultValue={course?.instructor ?? ""} name="instructor" />
      </Field>
      <Field error={state.fieldErrors?.color?.[0]} label="Renk" name="color">
        <SelectInput defaultValue={course?.color ?? "#3659d9"} name="color">
          {COLOR_OPTIONS.map(({ label, value }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field error={state.fieldErrors?.credit?.[0]} label="Kredi" name="credit">
        <TextInput
          defaultValue={course?.credit ?? ""}
          min="0"
          name="credit"
          step="0.5"
          type="number"
        />
      </Field>
      <Field error={state.fieldErrors?.ects?.[0]} label="AKTS" name="ects">
        <TextInput defaultValue={course?.ects ?? ""} min="0" name="ects" step="0.5" type="number" />
      </Field>
      <Field
        error={state.fieldErrors?.difficulty_level?.[0]}
        label="Zorluk düzeyi"
        name="difficulty_level"
      >
        <SelectInput defaultValue={course?.difficulty_level ?? 3} name="difficulty_level">
          {[1, 2, 3, 4, 5].map((value) => (
            <option key={value} value={value}>
              {value} / 5
            </option>
          ))}
        </SelectInput>
      </Field>
      <div className="form-actions">
        <SubmitButton>{course ? "Değişiklikleri kaydet" : "Ders ekle"}</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
