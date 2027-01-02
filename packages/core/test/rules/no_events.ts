import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {NoEvents} from "../../src/rules";

async function run(abap: string): Promise<string[]> {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap));
  await reg.parseAsync();
  const rule = new NoEvents();
  rule.initialize(reg);
  return rule.run(reg.getFirstObject()!).map(i => `${i.getStart().getRow()},${i.getStart().getCol()}: ${i.getMessage()}`);
}

const define = (name: string) => `Do not define event ${name}, call a method of an interface instead`;
const raise = (name: string) => `Do not raise event ${name}, call a method of an interface instead`;

const tests: {title: string, abap: string, expected: string[]}[] = [
  {title: "parser error", abap: "sdf lksjdf lkj sdf", expected: []},
  {title: "EVENTS", abap: "CLASS lcl DEFINITION.\n  PUBLIC SECTION.\n    EVENTS changed.\nENDCLASS.",
    expected: ["3,12: " + define("changed")]},
  {title: "EVENTS with a parameter", abap: "CLASS lcl DEFINITION.\n  PUBLIC SECTION.\n    EVENTS moved EXPORTING VALUE(x) TYPE i.\nENDCLASS.",
    expected: ["3,12: " + define("moved")]},
  {title: "CLASS-EVENTS", abap: "CLASS lcl DEFINITION.\n  PUBLIC SECTION.\n    CLASS-EVENTS created.\nENDCLASS.",
    expected: ["3,18: " + define("created")]},
  {title: "in an interface", abap: "INTERFACE lif.\n  EVENTS changed.\nENDINTERFACE.",
    expected: ["2,10: " + define("changed")]},
  {title: "chained, one issue for each event", abap: "INTERFACE lif.\n  EVENTS: changed,\n    moved.\nENDINTERFACE.",
    expected: ["2,11: " + define("changed"), "3,5: " + define("moved")]},
  {title: "RAISE EVENT", abap: "RAISE EVENT changed.", expected: ["1,13: " + raise("changed")]},
  {title: "RAISE EVENT with a parameter", abap: "RAISE EVENT moved EXPORTING x = 2.", expected: ["1,13: " + raise("moved")]},
  {title: "RAISE EVENT, event of an interface", abap: "RAISE EVENT lif~changed.", expected: ["1,13: " + raise("lif~changed")]},
  {title: "RAISE ENTITY EVENT", abap: "RAISE ENTITY EVENT zentity~created FROM events.", expected: []},
  {title: "RAISE EXCEPTION", abap: "RAISE EXCEPTION TYPE zcx_error.", expected: []},
  {title: "SET HANDLER", abap: "SET HANDLER me->on_double_click FOR table->get_event( ).", expected: []},
  {title: "handler method",
    abap: "CLASS lcl DEFINITION.\n  PUBLIC SECTION.\n    METHODS on_double_click FOR EVENT double_click OF cl_salv_events_table IMPORTING row.\nENDCLASS.",
    expected: []},
];

describe("Rule: no_events", () => {
  for (const test of tests) {
    it(test.title, async () => {
      expect(await run(test.abap)).to.deep.equal(test.expected);
    });
  }

  it("on by default", async () => {
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", "RAISE EVENT changed."));
    await reg.parseAsync();
    expect(reg.findIssues().filter(i => i.getKey() === "no_events").length).to.equal(1);
  });
});
