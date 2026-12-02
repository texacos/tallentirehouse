import { createServerFn } from "@tanstack/react-start";
import { fetchCategoryRows } from "./catalog.server";

/** Public category tree from the database. */
export const fetchCategories = createServerFn({ method: "GET" }).handler(async () =>
  fetchCategoryRows(),
);
