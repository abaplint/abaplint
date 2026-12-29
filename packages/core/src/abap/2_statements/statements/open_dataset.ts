import {IStatement} from "./_statement";
import {verNotLang, str, seq, alt, altPrio, per, opt} from "../combi";
import {Target, Source} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class OpenDataset implements IStatement {

  public getMatcher(): IStatementRunnable {
    const binaryOrText = altPrio("BINARY MODE", "TEXT MODE");
    // the byte order is only possible for the legacy modes, directly after MODE
    const legacy = seq("LEGACY", binaryOrText, opt(altPrio("BIG ENDIAN", "LITTLE ENDIAN")));
    const mode = seq("IN", altPrio(legacy, binaryOrText));

    const code = seq("CODE PAGE", Source);

    const direction = seq("FOR", altPrio("OUTPUT", "INPUT", "UPDATE", "APPENDING"));
    const encoding = seq("ENCODING", altPrio("DEFAULT", "UTF-8", "NON-UNICODE"));
    const pos = seq("AT POSITION", Source);
    const message = seq("MESSAGE", Target);
    const ignoring = str("IGNORING CONVERSION ERRORS");
    const replacement = seq("REPLACEMENT CHARACTER", Source);
    const bom = str("SKIPPING BYTE-ORDER MARK");
    const wbom = str("WITH BYTE-ORDER MARK");
    const type = seq("TYPE", Source);
    const filter = seq("FILTER", Source);
    const linetype = altPrio("SMART", "NATIVE", "UNIX");
    const feed = seq("WITH", linetype, "LINEFEED");
    const windows = str("WITH WINDOWS LINEFEED");

    // FOR access and IN mode are mandatory additions in Unicode programs, #4753,
    // the remaining additions may appear before, between or after them
    const others = () => opt(per(type, wbom, replacement, filter, encoding, pos, message, ignoring, bom, code, feed, windows));
    const mandatory = alt(seq(direction, others(), mode),
                          seq(mode, others(), direction));

    const ret = seq("OPEN DATASET",
                    Source,
                    others(),
                    mandatory,
                    others());

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
