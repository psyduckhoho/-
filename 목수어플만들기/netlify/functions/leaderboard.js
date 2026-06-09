// 랭킹 시스템 — Supabase를 통한 사용자 통계 저장/조회
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Content-Type': 'application/json'
};

function sbHeaders() {
  return {
    'apikey': SUPABASE_KEY,
    'Authorization': `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json'
  };
}

exports.handler = async (event) => {
  // CORS preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders, body: '' };
  }

  // Supabase 미설정 시 빈 리스트 반환 (앱은 정상 작동)
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify([])
    };
  }

  // GET: 랭킹 조회
  if (event.httpMethod === 'GET') {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/safesite_users?order=analysis_count.desc,save_count.desc&limit=20&select=nickname,analysis_count,save_count,last_active,join_date`,
        { headers: sbHeaders() }
      );
      const data = await res.json();
      return { statusCode: 200, headers: corsHeaders, body: JSON.stringify(Array.isArray(data) ? data : []) };
    } catch (err) {
      return { statusCode: 200, headers: corsHeaders, body: JSON.stringify([]) };
    }
  }

  // POST: 사용자 통계 업데이트
  if (event.httpMethod === 'POST') {
    let body;
    try { body = JSON.parse(event.body); } catch { return { statusCode: 400, headers: corsHeaders, body: '{}' }; }

    const { nickname, action } = body;
    if (!nickname) return { statusCode: 400, headers: corsHeaders, body: '{}' };

    const today = new Date().toISOString().slice(0, 10);

    try {
      // 기존 사용자 조회
      const getRes = await fetch(
        `${SUPABASE_URL}/rest/v1/safesite_users?nickname=eq.${encodeURIComponent(nickname)}&select=*`,
        { headers: sbHeaders() }
      );
      const users = await getRes.json();
      const existing = Array.isArray(users) ? users[0] : null;

      if (!existing) {
        // 신규 사용자 생성
        await fetch(`${SUPABASE_URL}/rest/v1/safesite_users`, {
          method: 'POST',
          headers: { ...sbHeaders(), 'Prefer': 'return=minimal' },
          body: JSON.stringify({
            nickname,
            analysis_count: action === 'analyze' ? 1 : 0,
            save_count: action === 'save' ? 1 : 0,
            last_active: today,
            join_date: today
          })
        });
      } else {
        // 기존 사용자 업데이트
        await fetch(
          `${SUPABASE_URL}/rest/v1/safesite_users?nickname=eq.${encodeURIComponent(nickname)}`,
          {
            method: 'PATCH',
            headers: { ...sbHeaders(), 'Prefer': 'return=minimal' },
            body: JSON.stringify({
              analysis_count: (existing.analysis_count || 0) + (action === 'analyze' ? 1 : 0),
              save_count: (existing.save_count || 0) + (action === 'save' ? 1 : 0),
              last_active: today
            })
          }
        );
      }

      // 최신 랭킹 반환
      const lbRes = await fetch(
        `${SUPABASE_URL}/rest/v1/safesite_users?order=analysis_count.desc,save_count.desc&limit=20&select=nickname,analysis_count,save_count,last_active,join_date`,
        { headers: sbHeaders() }
      );
      const lb = await lbRes.json();
      return { statusCode: 200, headers: corsHeaders, body: JSON.stringify(Array.isArray(lb) ? lb : []) };
    } catch (err) {
      return { statusCode: 200, headers: corsHeaders, body: JSON.stringify([]) };
    }
  }

  return { statusCode: 405, headers: corsHeaders, body: 'Method Not Allowed' };
};
