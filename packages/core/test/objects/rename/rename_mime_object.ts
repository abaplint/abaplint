import {MemoryFile, Registry} from "../../../src";
import {expect} from "chai";
import {Renamer} from "../../../src/objects/rename/renamer";
import {IFile} from "../../../src/files/_ifile";

const guid = "027c66aaa6591edfa9bb6b42f39e45dd";

function mimeXML(url: string, fileName: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_SMIM" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <URL>${url}</URL>
   <CLASS>M_APP_L</CLASS>
   <EXTRA>
    <FILE_NAME>${fileName}</FILE_NAME>
    <MIMETYPE>audio/mpeg</MIMETYPE>
    <PARENT_FOLDER_ID>0050569181751EE2B6CA1792CBB4940F</PARENT_FOLDER_ID>
   </EXTRA>
  </asx:values>
 </asx:abap>
</abapGit>`;
}

function rename(newName: string, files: IFile[] = []): Map<string, string> {
  const reg = new Registry().addFiles([
    new MemoryFile(guid + ".smim.xml", mimeXML("/SAP/PUBLIC/BC/ABAP/mime_demo/zdemo_sound.mp3", "zdemo_sound.mp3")),
    new MemoryFile(guid + ".smim.zdemo_sound.mp3", "data"),
    ...files,
  ]).parse();
  new Renamer(reg).rename("SMIM", guid, newName);
  const result = new Map<string, string>();
  for (const f of reg.getFiles()) {
    result.set(f.getFilename(), f.getRaw());
  }
  return result;
}

describe("Rename SMIM", () => {

  it("the URL, the file name and the data file, the GUID stays", () => {
    const result = rename("zcase_sound.mp3");
    expect(Array.from(result.keys()).sort()).to.deep.equal([guid + ".smim.xml", guid + ".smim.zcase_sound.mp3"]);
    const xml = result.get(guid + ".smim.xml")!;
    expect(xml).to.include("<URL>/SAP/PUBLIC/BC/ABAP/mime_demo/zcase_sound.mp3</URL>");
    expect(xml).to.include("<FILE_NAME>zcase_sound.mp3</FILE_NAME>");
    expect(xml).to.not.include("zdemo_sound");
    expect(result.get(guid + ".smim.zcase_sound.mp3")).to.equal("data");
  });

  it("the whole URL in string literals and templates, a longer URL and a comment stay", () => {
    const prog = `REPORT zprog_mime.
* /SAP/PUBLIC/BC/ABAP/mime_demo/zdemo_sound.mp3
DATA(a) = \`/SAP/PUBLIC/BC/ABAP/mime_demo/zdemo_sound.mp3\`.
DATA(b) = |{ a } and /sap/public/bc/abap/mime_demo/zdemo_sound.mp3|.
DATA(c) = '/SAP/PUBLIC/BC/ABAP/mime_demo/zdemo_sound.mp3.bak'.
DATA(d) = 'zdemo_sound.mp3'.`;
    const result = rename("zcase_sound.mp3", [new MemoryFile("zprog_mime.prog.abap", prog)]);
    expect(result.get("zprog_mime.prog.abap")).to.equal(`REPORT zprog_mime.
* /SAP/PUBLIC/BC/ABAP/mime_demo/zdemo_sound.mp3
DATA(a) = \`/SAP/PUBLIC/BC/ABAP/mime_demo/zcase_sound.mp3\`.
DATA(b) = |{ a } and /sap/public/bc/abap/mime_demo/zcase_sound.mp3|.
DATA(c) = '/SAP/PUBLIC/BC/ABAP/mime_demo/zdemo_sound.mp3.bak'.
DATA(d) = 'zdemo_sound.mp3'.`);
  });

  it("a folder has no file name", () => {
    const folder = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_SMIM" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <URL>/SAP/PUBLIC/BC/ABAP/mime_demo</URL>
   <FOLDER>X</FOLDER>
   <CLASS>M_APP_L</CLASS>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const reg = new Registry().addFile(new MemoryFile("0050569181751ee2b6ca1792cbb4940f.smim.xml", folder)).parse();
    expect(() => new Renamer(reg).rename("SMIM", "0050569181751ee2b6ca1792cbb4940f", "x")).to.throw("folder");
  });

});
