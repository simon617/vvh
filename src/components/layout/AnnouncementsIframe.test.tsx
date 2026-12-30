import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AnnouncementsIframe from "./AnnouncementsIframe";

describe("AnnouncementsIframe", () => {
  it("shows localized loading text until the iframe loads", () => {
    render(
      <AnnouncementsIframe
        src="https://example.com/announcements"
        title="Announcements"
        loadingText="Loading..."
      />
    );

    expect(screen.getByText("Loading...")).toBeInTheDocument();

    fireEvent.load(screen.getByTitle("Announcements"));

    expect(screen.queryByText("Loading...")).not.toBeInTheDocument();
  });

  it("supports Chinese loading text", () => {
    render(
      <AnnouncementsIframe
        src="https://example.com/announcements"
        title="公告及通函"
        loadingText="載入中..."
      />
    );

    expect(screen.getByText("載入中...")).toBeInTheDocument();
  });
});
