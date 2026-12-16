// 单核心覆写。只构建策略组和保存选择，分流由配套 YAML 统一管理。
// 不改原始节点、监听端口、解析设置或系统代理，不测速、不轮换出口。
function main(config) {
  const pinned = new Set(["US","SG","JP","HK","UK"]);
  const fixed = new Set([...pinned,"TW","KR","DE","CA","AU"]);
  const maxRate = 1;
  const showAllRegions = false;
  const old = Array.isArray(config["proxy-groups"]) ? config["proxy-groups"] : [];
  const raw = Array.isArray(config.proxies) ? config.proxies : [];
  const normalize = v => v.normalize("NFKC").replace(/[\u200b-\u200d\ufeff]/g," ").trim();
  const notice = /剩余流量|剩餘流量|到期时间|到期時間|距离下次重置|套餐到期|官网地址|更新订阅|流量重置|流量已用|流量耗尽|^(?:traffic left|expires? (?:at|on)|reset in)\b/i;
  const residential = /家宽|家寬|家庭宽带|家庭寬帶|宽带|寬帶|住宅|住家|家庭IP|Residential|Home|Broadband/i;
  // 仅接受带倍率标记的数字，多次标注取最高值。避免将 2.0x 尾部误读成 0x。
  function rate(text) {
    const values = [];
    const suffix = /(?:^|[.](?=\d+[.]\d+)|[^a-z0-9.])((?:\d+)?\.\d+|\d+)\s*(?:x|×|倍)(?![a-z0-9])/ig;
    const prefix = /(?:^|[^a-z0-9.])(?:x|×)\s*((?:\d+)?\.\d+|\d+)(?![a-z0-9.])/ig;
    for (const re of [suffix,prefix]) {
      let m;
      while ((m = re.exec(text))) values.push(Number(m[1]));
    }
    return values.length ? Math.max(...values) : Infinity;
  }
  const regions = [
    { code: "US", regex: /美国|🇺🇸|United\s*States|USA/i, shortCodes: ["US"] },
    { code: "SG", regex: /新加坡|狮城|🇸🇬|Singapore/i, shortCodes: ["SG"] },
    { code: "JP", regex: /日本|🇯🇵|Japan/i, shortCodes: ["JP"] },
    { code: "HK", regex: /香港|🇭🇰|Hong\s*Kong/i, shortCodes: ["HK"] },
    { code: "UK", regex: /英国|英國|🇬🇧|United\s*Kingdom|Britain|England/i, shortCodes: ["UK", "GB"] },
    { code: "TW", regex: /台湾|台灣|🇹🇼|Taiwan/i, shortCodes: ["TW"] },
    { code: "KR", regex: /韩国|韓國|南韩|南韓|🇰🇷|South\s*Korea|Korea/i, shortCodes: ["KR"] },
    { code: "DE", regex: /德国|德國|🇩🇪|Germany/i, shortCodes: ["DE"] },
    { code: "CA", regex: /加拿大|🇨🇦|Canada/i, shortCodes: ["CA"] },
    { code: "AU", regex: /澳大利亚|澳大利亞|澳洲|🇦🇺|Australia/i, shortCodes: ["AU"] },

    { code: "FR", regex: /法国|法國|🇫🇷|France/i, shortCodes: ["FR"] },
    { code: "NL", regex: /荷兰|荷蘭|🇳🇱|Netherlands|Holland/i, shortCodes: ["NL"] },
    { code: "CH", regex: /瑞士|🇨🇭|Switzerland/i, shortCodes: ["CH"] },
    { code: "IT", regex: /意大利|義大利|🇮🇹|Italy/i, shortCodes: ["IT"] },
    { code: "ES", regex: /西班牙|🇪🇸|Spain/i, shortCodes: ["ES"] },
    { code: "SE", regex: /瑞典|🇸🇪|Sweden/i, shortCodes: ["SE"] },
    { code: "NO", regex: /挪威|🇳🇴|Norway/i, shortCodes: ["NO"] },
    { code: "FI", regex: /芬兰|芬蘭|🇫🇮|Finland/i, shortCodes: ["FI"] },
    { code: "DK", regex: /丹麦|丹麥|🇩🇰|Denmark/i, shortCodes: ["DK"] },
    { code: "PL", regex: /波兰|波蘭|🇵🇱|Poland/i, shortCodes: ["PL"] },
    { code: "IE", regex: /爱尔兰|愛爾蘭|🇮🇪|Ireland/i, shortCodes: ["IE"] },
    { code: "AT", regex: /奥地利|奧地利|🇦🇹|Austria/i, shortCodes: ["AT"] },
    { code: "BE", regex: /比利时|比利時|🇧🇪|Belgium/i, shortCodes: ["BE"] },
    { code: "CZ", regex: /捷克|🇨🇿|Czech|Czechia/i, shortCodes: ["CZ"] },

    { code: "IN", regex: /印度(?!尼西[亚亞])|🇮🇳|India(?!nesia)/i, shortCodes: ["IN"] },
    { code: "TH", regex: /泰国|泰國|🇹🇭|Thailand/i, shortCodes: ["TH"] },
    { code: "MY", regex: /马来西亚|馬來西亞|大马|大馬|🇲🇾|Malaysia/i, shortCodes: ["MY"] },
    { code: "PH", regex: /菲律宾|菲律賓|🇵🇭|Philippines/i, shortCodes: ["PH"] },
    { code: "ID", regex: /印度尼西亚|印度尼西亞|印尼|🇮🇩|Indonesia/i, shortCodes: ["ID"] },
    { code: "VN", regex: /越南|🇻🇳|Vietnam/i, shortCodes: ["VN"] },

    { code: "NZ", regex: /新西兰|新西蘭|紐西蘭|🇳🇿|New\s*Zealand/i, shortCodes: ["NZ"] },
    { code: "BR", regex: /巴西|🇧🇷|Brazil/i, shortCodes: ["BR"] },
    { code: "MX", regex: /墨西哥|🇲🇽|Mexico/i, shortCodes: ["MX"] },
    { code: "AE", regex: /阿联酋|阿聯酋|迪拜|杜拜|🇦🇪|United\s*Arab\s*Emirates|UAE|Dubai/i, shortCodes: ["AE"] },
    { code: "TR", regex: /土耳其|🇹🇷|Turkey|Türkiye/i, shortCodes: ["TR"] },
    { code: "RU", regex: /俄罗斯|俄羅斯|🇷🇺|Russia/i, shortCodes: ["RU"] },
    { code: "ZA", regex: /南非|🇿🇦|South\s*Africa/i, shortCodes: ["ZA"] },
    { code: "IL", regex: /以色列|🇮🇱|Israel/i, shortCodes: ["IL"] }
  ];
  // 每个节点只解析一次，保留原名和原顺序。完整地区名优先于独立缩写。
  const codes = new Map();
  for (const region of regions) {
    region.normal = [];
    region.home = [];
    for (const key of region.shortCodes) codes.set(key,region);
  }
  const all = [], home = [], normal = [], economy = [];
  const seen = new Set();
  for (const item of raw) {
    const name = item && item.name;
    if (typeof name !== "string" || seen.has(name)) continue;
    const text = normalize(name);
    if (!text || notice.test(text)) continue;
    seen.add(name);
    all.push(name);
    const isHome = residential.test(text);
    (isHome ? home : normal).push(name);
    if (!isHome && rate(text) <= maxRate) economy.push(name);
    const matches = regions.filter(r => r.regex.test(text));
    if (!matches.length) {
      for (const word of text.toUpperCase().split(/[^A-Z0-9]+/)) {
        const region = codes.get(word);
        if (region && !matches.includes(region)) matches.push(region);
      }
    }
    // 多地区标注沿用原来的多组可选行为。
    for (const region of matches) (isHome ? region.home : region.normal).push(name);
  }
  const groups = [], managed = new Set(), available = new Set();
  function add(name, list, visible = true, permanent = true, locked = false) {
    managed.add(name);
    if (!list.length && !permanent) return;
    if (list.length) available.add(name);
    const group = {name, type:"select", proxies:list.length ? list : ["REJECT"], hidden:!visible || !list.length};
    if (locked) group["default-selected"] = "REJECT";
    groups.push(group);
  }
  add("MY-ALL",all);
  add("MY-HOME",home,false,false);
  add("MY-NON-HOME",normal,false,false);
  add("MY-DIRECT",["DIRECT"],false);
  add("MY-LOW-COST",economy);
  add("MY-STREAM",["MY-LOW-COST"],economy.length > 0);
  add("TELEGRAM-PROXY",economy.length ? ["MY-LOW-COST",...economy] : ["REJECT"]);
  const us = codes.get("US");
  const ai = [...us.home,...us.normal];
  add("AI-STABLE-PROXY",["REJECT",...ai],true,true,true);
  for (const app of ["CODEX","GEMINI","CLAUDE"]) {
    add(app+"-PROXY",["REJECT","AI-STABLE-PROXY",...ai],true,true,true);
  }
  add("MY-DOWNLOAD",economy.length ? ["DIRECT","MY-LOW-COST"] : ["DIRECT"]);
  const byCountry = [], byHome = [];
  for (const region of regions) {
    const key = "MY-"+region.code;
    const visible = showAllRegions || pinned.has(region.code);
    add(key,region.normal,visible,fixed.has(region.code));
    add(key+"-HOME",region.home,visible);
    if (region.normal.length) byCountry.push(key);
    if (region.home.length) byHome.push(key+"-HOME");
  }
  add("MY-COUNTRIES",byCountry);
  add("MY-HOME-COUNTRIES",byHome);
  const browsers = [...byHome,...byCountry,...["MY-HOME","MY-NON-HOME","MY-ALL"].filter(n => available.has(n))];
  add("FIREFOX-PROXY",browsers);
  add("VIVALDI-PROXY",browsers.slice(),false);
  const keep = old.filter(g => g && !managed.has(g.name) && !/^MY-LISTENER-[A-Z]{2}-HOME$/i.test(g.name));
  config["proxy-groups"] = [...keep,...groups];
  if (!config.profile || typeof config.profile !== "object" || Array.isArray(config.profile)) config.profile = {};
  config.profile["store-selected"] = true;
  return config;
}
