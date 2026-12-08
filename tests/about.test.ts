import { describe, expect, it } from "vitest";
import { aboutPractice } from "../src/content/about";

describe("About the practice panel content", () => {
  it("keeps the requested section order and consulting copy", () => {
    const headings = [
      "The daily rhythm",
      "Reading the mandala",
      "Shambhavi Mahamudra Kriya",
      "Isha Kriya",
      "Sodarshan Chakra Kriya",
      "Build your own practice tracker",
    ];
    const headingPositions = headings.map((heading) =>
      aboutPractice.indexOf(`<h3>${heading}</h3>`),
    );

    expect(headingPositions.every((position) => position >= 0)).toBe(true);
    expect(headingPositions).toEqual([...headingPositions].sort((a, b) => a - b));
    expect(aboutPractice).toContain(
      "Would you like a digital record of your own practice? I offer technical consulting on designing and building a tracker like this one, shaped around the practices you keep: guided sessions, cycles, commitments and notes. I can help you set it up, connect it to your own repository, and publish it so you can maintain it yourself.",
    );
    expect(aboutPractice).toContain(
      'For design and setup inquiries, email me at <a href="mailto:iain@iainconsulting.com">iain@iainconsulting.com</a>.',
    );
    expect(aboutPractice).not.toContain("What research has found");
    expect(aboutPractice).not.toContain("Peterson et al., 2017");
    expect(aboutPractice).not.toContain("Swaminathan et al., 2025");
    expect(aboutPractice).not.toContain("iain@safe-passage-strategies.com");
    expect(aboutPractice).not.toContain('mailto:iain@iainconsulting.com" target=');
  });
});
