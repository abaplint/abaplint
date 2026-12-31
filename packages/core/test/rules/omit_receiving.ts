import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {expect} from "chai";
import {Issue} from "../../src/issue";
import {OmitReceiving} from "../../src/rules/omit_receiving";
import {testRuleFix} from "./_utils";

async function findIssues(abap: string, filename: string): Promise<readonly Issue[]> {
  const reg = new Registry().addFile(new MemoryFile(filename, abap));
  await reg.parseAsync();
  const rule = new OmitReceiving();
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

describe("Rule: omit_receiving", () => {
  it("does not flag classic exceptions", async () => {
    const issues = await findIssues("read( RECEIVING result = text EXCEPTIONS failed = 1 ).", "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("keeps the diagnostic without a fix when rewriting could discard syntax", async () => {
    for (const abap of [
      "read( RECEIVING result = rows[ get_index( ) ]-text ).",
      "CALL METHOD obj->read( RECEIVING result = text ).",
      "read( IMPORTING status = code RECEIVING result = text ).",
      "read( CHANGING buffer = buf RECEIVING result = text ).",
      'read( RECEIVING " keep this comment\n result = text ).',
    ]) {
      const issues = await findIssues(abap, "zreport.prog.abap");
      expect(issues.length, abap).to.equal(1);
      expect(issues[0].getDefaultFix(), abap).to.equal(undefined);
    }
  });
  it("parser error", async () => {
    const abap = "parser error";
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

  it("simple", async () => {
    const abap = `
    upload_pack(
      EXPORTING
        io_client       = lo_client
        iv_url          = iv_url
        iv_deepen_level = iv_deepen_level
        it_hashes       = lt_hashes
      RECEIVING
        rt_objects      = et_objects ).`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(1);
  });

  it("fixed", async () => {
    const abap = `
    bar = upload_pack(
      io_client       = lo_client
      iv_url          = iv_url
      iv_deepen_level = iv_deepen_level
      it_hashes       = lt_hashes ).`;
    const issues = await findIssues(abap, "zreport.prog.abap");
    expect(issues.length).to.equal(0);
  });

});

testRuleFix([
  {input: "obj->read( RECEIVING result = text ).", output: "text = obj->read( )."},
  {input: "cl_reader=>read( exporting id = key receiving result = DATA(text) ).",
    output: "DATA(text) = cl_reader=>read( id = key )."},
  {input: `read(
  EXPORTING
    id = key
    mode = get_mode( )
  RECEIVING
    result = text ).`,
  output: `text = read(
    id = key
    mode = get_mode( ) ).`},
], OmitReceiving);
