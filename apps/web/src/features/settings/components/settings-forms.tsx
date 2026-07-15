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
import { DAY_LABELS } from "@/lib/labels";

import {
  sendTestNotificationAction,
  updatePreferencesAction,
  updateProfileAction,
} from "../actions";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type Preferences = Database["public"]["Tables"]["notification_preferences"]["Row"];

export function ProfileForm({ profile }: { readonly profile: Profile }) {
  const [state, action] = useActionState(updateProfileAction, INITIAL_ACTION_STATE);
  return (
    <form action={action} className="form-grid">
      <Field error={state.fieldErrors.full_name?.[0]} label="Ad soyad" name="full_name" required>
        <TextInput defaultValue={profile.full_name ?? ""} name="full_name" required />
      </Field>
      <Field label="E-posta" name="profile_email">
        <TextInput disabled id="profile_email" value={profile.email ?? ""} />
      </Field>
      <Field label="Saat dilimi" name="timezone">
        <SelectInput defaultValue={profile.timezone} name="timezone">
          {["Europe/Istanbul", "UTC", "Europe/London", "Europe/Berlin"].map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field label="Dil" name="locale">
        <SelectInput defaultValue={profile.locale} name="locale">
          <option value="tr-TR">Türkçe</option>
          <option value="en-US">English</option>
        </SelectInput>
      </Field>
      <Field label="Hafta başlangıcı" name="week_starts_on">
        <SelectInput defaultValue={profile.week_starts_on} name="week_starts_on">
          {DAY_LABELS.map((label, index) => (
            <option key={label} value={index}>
              {label}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field label="Günlük özet saati" name="daily_summary_time">
        <TextInput
          defaultValue={profile.daily_summary_time?.slice(0, 5) ?? ""}
          name="daily_summary_time"
          type="time"
        />
      </Field>
      <Field label="Akşam özeti saati" name="evening_summary_time">
        <TextInput
          defaultValue={profile.evening_summary_time?.slice(0, 5) ?? ""}
          name="evening_summary_time"
          type="time"
        />
      </Field>
      <div className="form-actions">
        <SubmitButton>Profili kaydet</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

const defaults = {
  assignment_reminders_enabled: true,
  daily_summary_enabled: true,
  email_enabled: true,
  evening_summary_enabled: true,
  exam_reminders_enabled: true,
  push_enabled: true,
  quiet_hours_end: "08:00",
  quiet_hours_start: "23:00",
  telegram_enabled: false,
};
export function PreferencesForm({ preferences }: { readonly preferences: Preferences | null }) {
  const value = preferences ?? defaults;
  const [state, action] = useActionState(updatePreferencesAction, INITIAL_ACTION_STATE);
  const toggles = [
    ["email_enabled", "E-posta bildirimleri"],
    ["push_enabled", "Anlık bildirimler"],
    ["telegram_enabled", "Telegram bildirimleri"],
    ["daily_summary_enabled", "Günlük özet"],
    ["evening_summary_enabled", "Akşam özeti"],
    ["assignment_reminders_enabled", "Ödev hatırlatmaları"],
    ["exam_reminders_enabled", "Sınav hatırlatmaları"],
  ] as const;
  return (
    <form action={action} className="form-grid">
      <div className="checkbox-grid">
        {toggles.map(([name, label]) => (
          <label className="checkbox-field" key={name}>
            <input defaultChecked={value[name]} name={name} type="checkbox" />
            {label}
          </label>
        ))}
      </div>
      <Field label="Sessiz saat başlangıcı" name="quiet_hours_start">
        <TextInput
          defaultValue={value.quiet_hours_start.slice(0, 5)}
          name="quiet_hours_start"
          required
          type="time"
        />
      </Field>
      <Field label="Sessiz saat bitişi" name="quiet_hours_end">
        <TextInput
          defaultValue={value.quiet_hours_end.slice(0, 5)}
          name="quiet_hours_end"
          required
          type="time"
        />
      </Field>
      <div className="form-actions">
        <SubmitButton>Tercihleri kaydet</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

export function NotificationTestForm() {
  const [state, action] = useActionState(sendTestNotificationAction, INITIAL_ACTION_STATE);
  return (
    <form action={action} className="form-grid">
      <p className="muted">
        Test gönderimleri yalnızca kimliği doğrulanmış sunucu işlemi üzerinden yapılır.
      </p>
      <div className="form-actions">
        <button className="button button-secondary" name="channel" type="submit" value="email">
          Test e-postası gönder
        </button>
        <button className="button button-secondary" name="channel" type="submit" value="push">
          Test push gönder
        </button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
