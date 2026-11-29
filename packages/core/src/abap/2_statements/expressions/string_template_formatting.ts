import {seq, per, altPrio, ver, Expression, AlsoIn} from "../combi";
import {Source} from ".";
import {IStatementRunnable} from "../statement_runnable";
import {Release} from "../../../version";
import {Dynamic} from "./dynamic";

export class StringTemplateFormatting extends Expression {

  public getRunnable(): IStatementRunnable {

    // https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-us/abapcompute_string_format_options.html
    const alphaOptions = altPrio("OUT", "RAW", "IN", Source, Dynamic);

    const alignOptions = altPrio("LEFT", "RIGHT", "CENTER", Source, Dynamic);

    const dateTimeOptions = altPrio("RAW", "ISO", "USER", "ENVIRONMENT", Source, Dynamic);

    const timeStampOptions = altPrio("SPACE", "ISO", "USER", "ENVIRONMENT", Source, Dynamic);

    const numberOptions = altPrio("RAW", "USER", "ENVIRONMENT", Source, Dynamic);

    const signOptions = altPrio("LEFT", "LEFTPLUS", "LEFTSPACE", "RIGHT", "RIGHTPLUS", "RIGHTSPACE", Source, Dynamic);

    const caseOptions = altPrio("RAW", "UPPER", "LOWER", Source, Dynamic);

    const zeroXSDOptions = altPrio("YES", "NO", Source, Dynamic);

    const styleOptions = altPrio("SIMPLE",
                                 "SIGN_AS_POSTFIX",
                                 "SCALE_PRESERVING",
                                 "SCIENTIFIC",
                                 "SCIENTIFIC_WITH_LEADING_ZERO",
                                 "SCALE_PRESERVING_SCIENTIFIC",
                                 "ENGINEERING",
                                 Source,
                                 Dynamic);

    const width = seq("WIDTH =", Source);
    const align = seq("ALIGN =", alignOptions);
    const timezone = seq("TIMEZONE =", Source);
    const timestamp = seq("TIMESTAMP =", timeStampOptions);
    const pad = seq("PAD =", Source);
    const number = seq("NUMBER =", numberOptions);
    const sign = seq("SIGN =", signOptions);
    const decimals = seq("DECIMALS =", Source);
    const alpha = ver(Release.v740sp02, seq("ALPHA =", alphaOptions), {also: AlsoIn.OpenABAP});
    const xsd = ver(Release.v740sp02, seq("XSD =", zeroXSDOptions));
    const country = seq("COUNTRY =", Source);
    const currency = seq("CURRENCY =", Source);
    const style = seq("STYLE =", styleOptions);

    const exponent = seq("EXPONENT =", Source);
    const casing = seq("CASE =", caseOptions);
    const zero = seq("ZERO =", zeroXSDOptions);
    const date = seq("DATE =", dateTimeOptions);
    const time = seq("TIME =", dateTimeOptions);

    // options which exclude each other are not distinguished here
    const formatting = per(sign, number, decimals, width, pad, alpha, align, country, currency, style, exponent,
                           casing, zero, xsd, date, time, timezone, timestamp);

    return formatting;
  }
}