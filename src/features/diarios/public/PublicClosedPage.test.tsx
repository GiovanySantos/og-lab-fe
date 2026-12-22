import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import diariesDefault from "../../../../contracts/diaries/v1/diaries.default.json";
import { publicRoutes } from "../../../app/publicRoutes";
import { server } from "../../../test/server";

const northern = diariesDefault.body.diaries[0]?.id ?? "";

/** The public app as it is served: the public routes with public diaries closed. */
function renderServed(path: string) {
  const requests: string[] = [];
  const listener = ({ request }: { readonly request: Request }) => {
    requests.push(request.url);
  };
  server.events.on("request:start", listener);
  const router = createMemoryRouter(publicRoutes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return {
    router,
    requests,
    stop: () => {
      server.events.removeListener("request:start", listener);
    },
  };
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("the public pages while public diaries are closed", () => {
  it("shows the closed page for the list and for every diary, with no link and no request", async () => {
    for (const path of ["/public/diaries", `/public/diaries/${northern}`]) {
      const view = renderServed(path);
      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: "Os diários públicos estão fechados",
        }),
      ).toBeInTheDocument();
      expect(document.title).toBe("Diários públicos · OGLAB");
      expect(
        screen.getByText(
          "Por enquanto, os diários do OG Lab são lidos só por membros, dentro do app.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryAllByRole("link")).toEqual([]);
      expect(view.requests).toEqual([]);
      view.stop();
      view.router.dispose();
      document.body.innerHTML = "";
    }
  });

  it("keeps the not-found page for any other address under /public", async () => {
    const view = renderServed("/public/entrar");
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Página não encontrada",
      }),
    ).toBeInTheDocument();
    expect(screen.queryAllByRole("link")).toEqual([]);
    view.stop();
    view.router.dispose();
  });
});
