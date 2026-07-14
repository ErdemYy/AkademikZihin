import {
  loadSupabaseServerEnvironment,
  loadSupabaseWebEnvironment,
} from "@akademikzihin/validation";

export const getSupabaseWebEnvironment = () => loadSupabaseWebEnvironment(process.env);

export const getSupabaseServerEnvironment = () => loadSupabaseServerEnvironment(process.env);
