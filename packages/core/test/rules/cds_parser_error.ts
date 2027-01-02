import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {expect} from "chai";
import {Issue} from "../../src/issue";
import {CDSParserError} from "../../src/rules";

async function findIssues(abap: string, filename = "foobar.ddls.asddls"): Promise<readonly Issue[]> {
  const reg = new Registry().addFile(new MemoryFile(filename, abap));
  await reg.parseAsync();
  const rule = new CDSParserError();
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

describe("Rule: cds_parser_error", () => {

  it("no error", async () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from zhvam_cust {
  key foo as sdfdsf
}`;
    const issues = await findIssues(cds);
    expect(issues.length).to.equal(0);
  });

  it("error", async () => {
    const cds = `parser error`;
    const issues = await findIssues(cds);
    expect(issues.length).to.equal(1);
  });

  it("empty file", async () => {
    const cds = ``;
    const issues = await findIssues(cds);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("empty file");
  });

  it("CDS type, no error", async () => {
    const issues = await findIssues(`define type zsimple : abap.int4`, "zsimple.drty.acds");
    expect(issues.length).to.equal(0);
  });

  it("DEFINE TYPE in a data definition", async () => {
    const issues = await findIssues(`define type foobar : abap.int4`);
    expect(issues.length).to.equal(1);
  });

  it("metadata extension, ANNOTATE VIEW with empty element list", async () => {
    const cds = `@Metadata.layer: #CUSTOMER
@EnterpriseSearch.enabled: true
annotate view SOME_VIEW with
{
}`;
    const issues = await findIssues(cds, "zsome_view.ddlx.asddlxs");
    expect(issues.length).to.equal(0);
  });

  it("metadata extension, ANNOTATE ENTITY with empty element list", async () => {
    const cds = `@Metadata.layer: #CUSTOMER
annotate entity SOME_ENTITY with {
};`;
    const issues = await findIssues(cds, "zsome_entity.ddlx.asddlxs");
    expect(issues.length).to.equal(0);
  });

  it("CDS type, error", async () => {
    const issues = await findIssues(`define type zsimple`, "zsimple.drty.acds");
    expect(issues.length).to.equal(1);
  });

});
