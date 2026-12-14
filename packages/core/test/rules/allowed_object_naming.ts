import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {AllowedObjectNaming} from "../../src/rules";
import {Issue} from "../../src/issue";

async function findIssues(filename: string): Promise<Issue[]> {
  const reg = new Registry().addFile(new MemoryFile(filename, ""));
  await reg.parseAsync();
  const rule = new AllowedObjectNaming();
  return rule.run(reg.getFirstObject()!);
}

describe("Rule: allowed_object_naming", () => {

  for (const kind of ["wdcc", "wdca"]) {
    it(`${kind}, padded configuration name`, async () => {
      expect(await findIssues(`zwdcc_demo${" ".repeat(22)}00.${kind}.xml`)).to.have.length(0);
      expect(await findIssues(`${"a".repeat(35)}.${kind}.xml`)).to.have.length(1);
    });
  }

  it("DTEL, exceeds length", async () => {
    const issues = await findIssues("very_long_data_element_name_moo_foobar_boo.dtel.xml");
    expect(issues.length).to.equal(1);
  });

  it("DTEL, okay", async () => {
    const issues = await findIssues("name.dtel.xml");
    expect(issues.length).to.equal(0);
  });

  it("VIEW, okay", async () => {
    const issues = await findIssues("name.view.xml");
    expect(issues.length).to.equal(0);
  });

  it("DTEL, bad characters", async () => {
    const issues = await findIssues("@foo£!.dtel.xml");
    expect(issues.length).to.equal(1);
  });

  it("DTEL, namespaced", async () => {
    const issues = await findIssues("#foobar#moo.dtel.xml");
    expect(issues.length).to.equal(0);
  });

  it("CLAS, namespaced", async () => {
    const issues = await findIssues("#foobar#cl_moo.clas.xml");
    expect(issues.length).to.equal(0);
  });

  it("SICF, with spaces", async () => {
    const issues = await findIssues("zzzzzx         34fdfa36f2a5b0c7d2a8cc037.sicf.xml");
    expect(issues.length).to.equal(0);
  });

  it("SMIM, ok", async () => {
    const issues = await findIssues("000c29f7ecfe1ed995a9bd75a2836628.smim.duesseldorf.geojson");
    expect(issues.length).to.equal(0);
  });

  it("SHI3, okay", async () => {
    const issues = await findIssues("22ecde72dc0b1ed99b99bb9fa4e48dd7.shi3.xml");
    expect(issues.length).to.equal(0);
  });

  it("NROB, okay", async () => {
    const issues = await findIssues("#abc#defg.nrob.xml");
    expect(issues.length).to.equal(0);
  });

  it("SUSO, okay", async () => {
    const issues = await findIssues("#abc#defg.suso.xml");
    expect(issues.length).to.equal(0);
  });

  it("MSAG, okay", async () => {
    const issues = await findIssues("%3e6.msag.xml");
    expect(issues.length).to.equal(0);
  });

  it("NSPC, okay", async () => {
    const issues = await findIssues("#foobar#.nspc.xml");
    expect(issues.length).to.equal(0);
  });

  it("SUSH, okay", async () => {
    const issues = await findIssues("1611324d464e377dc17f29f6dede51ht.sush.xml");
    expect(issues.length).to.equal(0);
  });

  it("SOTS, okay", async () => {
    const issues = await findIssues("ztest-dash-dash.sots.xml");
    expect(issues.length).to.equal(0);
  });

  it("W3MI, okay", async () => {
    const issues = await findIssues("zfoo#1.w3mi.xml");
    expect(issues.length).to.equal(0);
  });

  it("PROG, fail", async () => {
    const issues = await findIssues("zfo-bar4.prog.xml");
    expect(issues.length).to.equal(1);
  });

  it("DTEL, okay", async () => {
    const issues = await findIssues("name.dtel.xml");
    expect(issues.length).to.equal(0);
  });

  it("TABL, okay", async () => {
    const issues = await findIssues("name.tabl.xml");
    expect(issues.length).to.equal(0);
  });

  it("TABL, ok, structure names can be 30", async () => {
    const issues = await findIssues("name_name_name_name.tabl.xml");
    expect(issues.length).to.equal(0);
  });

  it("IWVB, ok, namespace", async () => {
    const issues = await findIssues("#foo#bar.iwvb.xml");
    expect(issues.length).to.equal(0);
  });

  it("OK, AFF based namespace", async () => {
    const issues = await findIssues("(foo)bar.sajc.json");
    expect(issues.length).to.equal(0);
  });

  it("OK, ZN02", async () => {
    const issues = await findIssues("#neptune#editor_monaco@c8613ae5-bbb5-4ec8-9871-675c1b41f734.zn02.#neptune#api.json");
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("TABL, ok, numbers", async () => {
    const issues = await findIssues("z012345.tabl.xml");
    expect(issues.length).to.equal(0);
  });

  it("TABL, too short", async () => {
    const issues = await findIssues("z.tabl.xml");
    expect(issues.length).to.equal(1);
  });

  it("TABL, underscore error", async () => {
    const issues = await findIssues("y_sdfsd.tabl.xml");
    expect(issues.length).to.equal(1);
  });

  it("TABL, underscore error, another", async () => {
    const issues = await findIssues("ya_sdfsd.tabl.xml");
    expect(issues.length).to.equal(1);
  });

  it("TABL, with namespace, ok", async () => {
    const issues = await findIssues("#mbtools#manifest.tabl.xml");
    expect(issues.length).to.equal(0);
  });

  it("TABL, CI_ ok", async () => {
    const issues = await findIssues("ci_hello_world.tabl.xml");
    expect(issues.length).to.equal(0);
  });

  it("ENQU, ok", async () => {
    const issues = await findIssues("eysdf.enqu.xml");
    expect(issues.length).to.equal(0);
  });

  it("SHI5, with dashes", async () => {
    expect(await findIssues("zab-cd-efg1.shi5.xml")).to.have.length(0);
  });

  it("SHI3, with dashes", async () => {
    expect(await findIssues("zfi-cr.shi3.xml")).to.have.length(0);
  });

  it("SCVI, with spaces and #, abapGit escapes # as %2523", async () => {
    expect(await findIssues("zvariant a%2523b c.scvi.xml")).to.have.length(0);
  });

  it("TRAN, with plus", async () => {
    expect(await findIssues("ztr+0.tran.xml")).to.have.length(0);
  });

  it("TRAN, with dash, fail", async () => {
    expect(await findIssues("ztr-0.tran.xml")).to.have.length(1);
  });

  it("PROG, escaped = counts as one character", async () => {
    expect(await findIssues("zmy_program%3d%3d%3d%3d%3d%3d%3d%3d%3d%3d%3dvc.prog.xml")).to.have.length(0);
  });

  it("PROG, escaped =, too long", async () => {
    expect(await findIssues("zmy_program" + "%3d".repeat(30) + "vc.prog.xml")).to.have.length(1);
  });

  it("SCVI, slash in the name", async () => {
    const reg = new Registry().addFile(new MemoryFile("ztest g#l us.scvi.xml", ""));
    await reg.parseAsync();
    const obj = reg.getFirstObject()!;
    expect(obj.getName()).to.equal("ZTEST G/L US");
    expect(new AllowedObjectNaming().run(obj)).to.have.length(0);
  });

  it("SCVI, namespaced", async () => {
    expect(await findIssues("#abc#variant.scvi.xml")).to.have.length(0);
  });

  it("SCVI, bad characters", async () => {
    expect(await findIssues("ztest@us.scvi.xml")).to.have.length(1);
  });

});
