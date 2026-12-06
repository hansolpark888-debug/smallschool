import { useSampleSchools } from './config';
import { SCHOOL_TYPES as SAMPLE_TYPES } from './sample-data';
import { REAL_SCHOOL_TYPES } from './real-schools';

// 학교 유형 고르기 목록. 실제 학교는 주소로 나눈 "읍·면 지역 / 동 지역"을 씁니다.
export const SCHOOL_TYPES = useSampleSchools ? SAMPLE_TYPES : REAL_SCHOOL_TYPES;
