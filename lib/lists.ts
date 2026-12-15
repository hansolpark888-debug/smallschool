import type { School } from './types';
import { groupOf, isJeonnamGwangju } from './regions';
import { kstDay, rotate, type NewsItem } from './news';

// 데이터로 만드는 주제별 학교 목록. 자료가 충분하고 출처가 분명한 것만 둡니다(빈 목록을 검색용으로 늘리지 않음).
export interface ListDef {
  slug: string; title: string; lead: string; source: string; note?: string; pick: (s: School) => boolean;
  question?: string; // 소식에 올라갈 때 묻는 말(예: 승마를 배우는 작은학교가 있다?)
  ranked?: { by: (s: School) => number; limit: number; show: (s: School) => string }; // 지역별 대신 순위로 보여 줄 때(작은 값이 먼저)
}
export const LISTS: ListDef[] = [
  {
    slug: 'city', title: '도시형 작은학교',
    lead: '도시(동 지역)에 있으면서 전교생이 60명 이하인 초등학교예요. 도시의 생활 편의와 작은학교의 가까운 교실을 함께 누릴 수 있어요.',
    source: '학교알리미 2026 공시 학교 기본정보의 소재지 구분(동 지역)',
    pick: (s) => s.type === '동 지역'
  },
  {
    slug: 'rural-study', title: '농산어촌 유학 학교',
    lead: '도시 학생이 일정 기간 전학해 와서 자연 속에서 배우는 농산어촌 유학을 운영하는 작은학교예요. 생활공간·주거지원 정보가 확인된 곳은 함께 적었어요.',
    source: '전남교육청 전남농산어촌유학 누리집 운영학교·생활공간 명단, 시·군 주거지원 보도 (2026-12-05 확인)',
    note: '지금은 전남광주만 확인했어요. 다른 시·도의 농산어촌 유학 학교는 차례로 확인해 더할게요. 목록에 없다고 운영하지 않는다는 뜻은 아니에요.',
    pick: (s) => s.tags.includes('농산어촌유학') && isJeonnamGwangju(s.region_sido)
  }
];
// ---------- 활동·특징으로 묶은 목록 (소식피드 '모아보기'에도 올라감) ----------
// 근거: 학교 소개 자료를 만들 때 학교알리미 공시 특색사업 계획서·학교 홈페이지에서 찾은 활동 낱말(activities).
// 활동 이름이 자료에 나온 학교만 모으고, 올해 실제 운영 여부는 학교에 확인하도록 안내함.
const ACT_SOURCE = '학교알리미 2026 공시 「교육운영 특색사업 계획」과 학교 홈페이지에서 찾은 활동 이름';
const ACT_NOTE = '자료에 활동 이름이 나온 학교를 모았어요. 해마다 바뀔 수 있으니 올해 운영하는지는 학교에 꼭 물어보세요. 목록에 없다고 하지 않는다는 뜻은 아니에요.';
const acts = (re: RegExp) => (s: School) => (s.activities || []).some((t) => re.test(t));
const activity = (slug: string, title: string, question: string, lead: string, re: RegExp): ListDef => ({ slug, title, question, lead, source: ACT_SOURCE, note: ACT_NOTE, pick: acts(re) });
LISTS.push(
  {
    slug: 'smallest', title: '전국에서 학생 수가 가장 적은 작은학교', question: '전국에서 학생 수가 가장 적은 학교는 어디일까요?',
    lead: '전교생이 가장 적은 초등학교(분교장 포함) 30곳이에요.',
    source: '학교알리미 2026 공시 학년별 학생 수', note: '공시 이후 전학·입학으로 지금 학생 수는 다를 수 있어요.',
    pick: (s) => s.total_students != null && s.total_students > 0,
    ranked: { by: (s) => s.total_students ?? 999, limit: 30, show: (s) => `전교생 ${s.total_students}명` }
  },
  {
    slug: 'more-teachers', title: '선생님이 학생만큼 많은 작은학교', question: '학생보다 선생님이 더 많은 학교도 있을까요?',
    lead: '공시된 교사 수가 전교생 수와 같거나 더 많은 학교예요.',
    source: '학교알리미 2026 공시 학년별 학생 수·교원 수', note: '교사 수는 공시 기준이라 지금과 다를 수 있어요.',
    pick: (s) => s.total_students != null && s.total_students > 0 && s.teachers != null && s.teachers >= s.total_students
  },
  activity('horse-riding', '승마를 배우는 작은학교', '승마를 배우는 작은학교가 있다?', '승마 활동이 자료에 나온 학교예요.', /승마/),
  activity('golf', '골프·파크골프를 배우는 작은학교', '초등학교에서 골프를 배운다고요?', '학교 안팎에서 골프나 파크골프를 배우는 활동이 자료에 나온 학교예요.', /골프/),
  activity('snow-ice', '스키·스케이트를 타는 작은학교', '겨울이면 스키장으로 가는 학교가 있다?', '스키·스키캠프·스케이트·눈썰매 활동이 자료에 나온 학교예요.', /스키|스케이트|눈썰매/),
  activity('water-sports', '서핑·요트·카누를 배우는 작은학교', '바다에서 서핑을 배우는 초등학교?', '서핑·요트·카누·카약·패들보드 같은 물 위 활동이 자료에 나온 학교예요.', /서핑|요트|카누|카약|패들/),
  activity('orchestra', '오케스트라·1인 1악기 작은학교', '전교생이 모두 악기 하나씩 연주하는 학교?', '오케스트라나 1인 1악기 활동이 자료에 나온 학교예요.', /오케스트라|1인 ?1악기/),
  activity('korean-music', '국악·사물놀이를 하는 작은학교', '사물놀이 장단이 울리는 학교를 찾는다면', '사물놀이·풍물·가야금·난타 활동이 자료에 나온 학교예요.', /사물놀이|풍물|가야금|난타/),
  activity('theater', '연극·뮤지컬을 하는 작은학교', '연극·뮤지컬을 하는 학교를 찾는다면', '연극·뮤지컬 활동이 자료에 나온 학교예요.', /연극|뮤지컬/),
  activity('drone', '드론을 날리는 작은학교', '운동장에서 드론을 날리는 학교?', '드론 교육 활동이 자료에 나온 학교예요.', /드론/),
  activity('woodwork', '목공을 배우는 작은학교', '톱질하고 망치질하며 배우는 목공 수업', '목공 활동이 자료에 나온 학교예요.', /목공/),
  activity('climbing', '클라이밍을 하는 작은학교', '학교에 클라이밍 벽이 있다고요?', '클라이밍(인공암벽) 활동이 자료에 나온 학교예요.', /클라이밍|암벽/),
  activity('camping', '야영·캠핑을 하는 작은학교', '친구들과 텐트에서 하룻밤, 학교 야영', '야영·캠핑 활동이 자료에 나온 학교예요.', /야영|캠핑/),
  activity('farming', '모내기·김장을 하는 작은학교', '직접 모내기하고 김장하는 학교', '모내기·벼농사·김장처럼 마을과 함께하는 농사 활동이 자료에 나온 학교예요.', /모내기|벼농사|논농사|김장/),
  activity('english-camp', '영어캠프를 가는 작은학교', '작은학교 아이들도 영어캠프에 간다?', '영어캠프 활동이 자료에 나온 학교예요.', /영어 ?캠프/),
  activity('abroad-trip', '해외 체험학습을 떠나는 작은학교', '작은학교 아이들이 해외로 체험학습을?', '해외(국외) 문화 체험·체험학습·어학연수 활동이 자료에 나온 학교예요.', /해외|국외/),
  activity('tidal-flat', '갯벌에서 배우는 작은학교', '장화 신고 갯벌로 수업 가는 학교?', '갯벌 체험·갯벌 생태 탐구 활동이 자료에 나온 학교예요.', /갯벌/),
  activity('stargazing', '별을 관측하는 작은학교', '밤하늘 별자리를 관측하는 학교가 있다?', '별자리 관찰·천체 관측 활동이 자료에 나온 학교예요.', /천체|별자리|별 ?관측/),
  activity('archery', '양궁·국궁을 배우는 작은학교', '초등학교에서 활을 쏜다고요?', '양궁이나 국궁(전통 활쏘기) 활동이 자료에 나온 학교예요.', /양궁|국궁/),
  // 2026-12-15 추가
  activity('unicycle', '외발자전거를 타는 작은학교', '바퀴 하나로 달리는 초등학생들?', '외발자전거 활동이 자료에 나온 학교예요.', /외발 ?자전거/),
  activity('film-making', '직접 영화를 만드는 작은학교', '아이들이 감독이 되어 영화를 찍는 학교?', '아이들이 시나리오를 쓰고 촬영하며 영화를 만드는 활동이 자료에 나온 학교예요.', /영화 ?(제작|만들기|촬영)|단편 ?영화|영화 예고편/),
  activity('kid-authors', '내 책을 쓰는 어린이 작가 작은학교', '초등학생이 자기 책을 쓰는 학교가 있다?', '책 쓰기, 문집·동시집 발간, 출판 기념회 같은 활동이 자료에 나온 학교예요.', /출판|책 ?쓰기|(시집|동시집|그림책|문집) ?발간/),
  activity('zipline', '짚라인·트리클라이밍을 하는 작은학교', '짚라인이나 나무 오르기로 숲 모험을 하는 학교?', '짚라인이나 트리클라이밍(나무 오르기) 활동이 자료에 나온 학교예요.', /짚라인|트리 ?클라이밍/)
);
export const listBySlug = (k: string) => LISTS.find((l) => l.slug === k) || null;

/** 소식피드 '모아보기': 묻는 말이 있는 목록을 소식으로. 학교 3곳을 예로 들고(날마다 바뀜), 목록으로 이어짐 */
export function listNews(schools: School[], day = kstDay()): NewsItem[] {
  const real = schools.filter((s) => s.verification_status !== 'sample');
  const at = day + 'T00:00:00+09:00';
  return rotate(LISTS.filter((l) => l.question), day, (l) => l.slug).flatMap((l) => {
    const list = real.filter(l.pick);
    if (list.length < 3) return [];
    const ex = l.ranked ? [...list].sort((a, b) => l.ranked!.by(a) - l.ranked!.by(b)).slice(0, 3) : rotate(list, day, (s) => s.slug).slice(0, 3);
    const where = (s: School) => `${s.name.replace(/초등학교/, '초')}(${groupOf(s.region_sido)} ${s.region_sigungu}${l.ranked ? ` · ${l.ranked.show(s)}` : ''})`;
    const count = l.ranked ? `가장 적은 ${Math.min(list.length, l.ranked.limit)}곳` : `전국 ${list.length}곳`;
    return [{ id: `list-${day}-${l.slug}`, school_id: '', kind: 'collection' as const, title: l.question!, summary: `${count}을 모았어요. ${ex.map(where).join(', ')} …`, tags: [], created_at: at, school: null, href: `/lists/${l.slug}` }];
  });
}
