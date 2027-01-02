import {expect} from "chai";
import {runMulti} from "./_syntax_utils";
import {dtelFieldNoComptype, tablXML} from "../../objects/rename/_ddic_xml";

const withParameters = `@AbapCatalog.sqlViewName: 'ZVPARAMS'
define view zi_params
  with parameters
    @Environment.systemField: #SYSTEM_LANGUAGE
    p_language : spras,
    p_date     : abap.dats
  as select from t000 {
  key mandt
}`;

const withoutParameters = `define view entity zi_plain as select from t000 {
  key mandt
}`;

const tabl = tablXML("ZTAB", [dtelFieldNoComptype("NAME", "ZNAME")], "TRANSP");

function run(code: string, ddls = withParameters) {
  return runMulti([
    {filename: "zi_params.ddls.asddls", contents: ddls},
    {filename: "zi_plain.ddls.asddls", contents: withoutParameters},
    {filename: "ztab.tabl.xml", contents: tabl},
    {filename: "zfoo.prog.abap", contents: code}]);
}

describe("syntax.ts, parameters of CDS entities in ABAP SQL", () => {

  it("all parameters supplied", () => {
    const issues = run(`SELECT * FROM zi_params( p_language = @sy-langu, p_date = @sy-datum ) INTO TABLE @DATA(lt_rows).`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("parameter names are not case sensitive, constant as value", () => {
    const issues = run(`SELECT * FROM zi_params( P_DATE = '20260101' ) INTO TABLE @DATA(lt_rows).`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("system field parameter can be omitted", () => {
    const issues = run(`SELECT * FROM zi_params( p_date = @sy-datum ) INTO TABLE @DATA(lt_rows).`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("system field parameter can be omitted, nested annotation", () => {
    const issues = run(`SELECT * FROM zi_params( p_language = @sy-langu ) INTO TABLE @DATA(lt_rows).`,
                       withParameters.replace("p_date     : abap.dats", "@Environment: { systemField: #SYSTEM_DATE } p_date : abap.dats"));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  for (const field of ["#SYSTEM_DATE", "#SYSTEM_TIME", "#SYSTEM_LANGUAGE", "#USER", "#USER_DATE", "#USER_TIMEZONE"]) {
    it("system field parameter can be omitted, " + field, () => {
      const issues = run(`SELECT * FROM zi_params( p_language = @sy-langu ) INTO TABLE @DATA(lt_rows).`,
                         withParameters.replace("p_date     : abap.dats", `@Environment.systemField: ${field} p_value : abap.char(12)`));
      expect(issues[0]?.getMessage()).to.equal(undefined);
    });
  }

  it("other annotation mentioning systemField", () => {
    const issues = run(`SELECT * FROM zi_params( p_language = @sy-langu ) INTO TABLE @DATA(lt_rows).`,
                       withParameters.replace("p_date     : abap.dats", "@EndUserText.label: 'systemField: #SYSTEM_DATE' p_date : abap.dats"));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(`CDS parameter "p_date" of "zi_params" must be supplied`);
  });

  it("client parameter is passed implicitly", () => {
    const issues = run(`SELECT * FROM zi_params( p_date = @sy-datum ) INTO TABLE @DATA(lt_rows).`,
                       withParameters.replace("with parameters", "with parameters @Environment.systemField: #CLIENT p_client : abap.clnt,"));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("client parameter cannot be supplied", () => {
    const issues = run(`SELECT * FROM zi_params( p_client = @sy-mandt, p_date = @sy-datum ) INTO TABLE @DATA(lt_rows).`,
                       withParameters.replace("with parameters", "with parameters @Environment.systemField: #CLIENT p_client : abap.clnt,"));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(`CDS parameter "p_client" is passed the client implicitly, it cannot be supplied`);
  });

  it("unknown system field value does not make the parameter optional", () => {
    const issues = run(`SELECT * FROM zi_params( p_language = @sy-langu ) INTO TABLE @DATA(lt_rows).`,
                       withParameters.replace("p_date     : abap.dats", "@Environment.systemField: #OTHER p_date : abap.dats"));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(`CDS parameter "p_date" of "zi_params" must be supplied`);
  });

  it("parameter not supplied", () => {
    const issues = run(`SELECT * FROM zi_params( p_language = @sy-langu ) INTO TABLE @DATA(lt_rows).`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(`CDS parameter "p_date" of "zi_params" must be supplied`);
  });

  it("no parameters supplied", () => {
    const issues = run(`SELECT * FROM zi_params INTO TABLE @DATA(lt_rows).`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(`CDS parameter "p_date" of "zi_params" must be supplied`);
  });

  it("parameter not declared", () => {
    const issues = run(`SELECT * FROM zi_params( p_date = @sy-datum, p_other = @sy-langu ) INTO TABLE @DATA(lt_rows).`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(`CDS parameter "p_other" not found in "zi_params"`);
  });

  it("parameters supplied to an entity without parameters", () => {
    const issues = run(`SELECT * FROM zi_plain( p_date = @sy-datum ) INTO TABLE @DATA(lt_rows).`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(`"zi_plain" has no parameters`);
  });

  it("parameters supplied to a database table", () => {
    const issues = run(`SELECT * FROM ztab( p_date = @sy-datum ) INTO TABLE @DATA(lt_rows).`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(`"ztab" has no parameters`);
  });

  it("parameters of a joined entity", () => {
    const issues = run(`SELECT ztab~name FROM ztab INNER JOIN zi_params( p_language = @sy-langu ) AS p ON p~mandt = ztab~name
  INTO TABLE @DATA(lt_rows).`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(`CDS parameter "p_date" of "zi_params" must be supplied`);
  });

  it("actual parameter is checked", () => {
    const issues = run(`SELECT * FROM zi_params( p_date = @lv_date ) INTO TABLE @DATA(lt_rows).`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`"lv_date" not found`);
  });

  it("actual parameter is a structure component", () => {
    const issues = run(`DATA: BEGIN OF ls_key, date TYPE d, END OF ls_key.
SELECT * FROM zi_params( p_date = @ls_key-date ) INTO TABLE @DATA(lt_rows).`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("actual parameter of an unknown entity is checked", () => {
    const issues = run(`SELECT * FROM i_void( p_date = @lv_date ) INTO TABLE @DATA(lt_rows).`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`"lv_date" not found`);
  });

  it("names are not checked via the SQL view name", () => {
    const issues = run(`SELECT * FROM zvparams INTO TABLE @DATA(lt_rows).`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("names are not checked if an extension is found for the name", () => {
    const issues = runMulti([
      {filename: "zx_params.ddls.asddls", contents: `extend view zi_params with zx_params { t000.mandt as other }`},
      {filename: "zi_params.ddls.asddls", contents: withParameters},
      {filename: "zfoo.prog.abap", contents: `SELECT * FROM zi_params( p_date = @sy-datum ) INTO TABLE @DATA(lt_rows).`}]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("names are not checked if the definition has a parser error", () => {
    const issues = run(`SELECT * FROM zvparams( p_other = @sy-datum ) INTO TABLE @DATA(lt_rows).`,
                       withParameters.replace("as select from", "as hello world"));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

});
